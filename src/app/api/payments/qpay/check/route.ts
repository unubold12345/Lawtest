import { NextResponse } from "next/server";
import { requestUserId } from "@/lib/mobileAuth";
import { prisma } from "@/lib/prisma";
import { rateLimit } from "@/lib/rateLimit";
import { settleQPayRequest } from "@/lib/payments";

async function ownRequest(req: Request, requestId: string) {
  const userId = await requestUserId(req);
  if (!userId) return { error: NextResponse.json({ error: "Нэвтрэх шаардлагатай" }, { status: 401 }) };
  if (!requestId || requestId.length > 64) return { error: NextResponse.json({ error: "requestId required" }, { status: 400 }) };
  const found = await prisma.paymentRequest.findUnique({ where: { id: requestId }, select: { userId: true, status: true, qpayInvoiceId: true } });
  if (!found || found.userId !== userId || !found.qpayInvoiceId) return { error: NextResponse.json({ error: "Хүсэлт олдсонгүй" }, { status: 404 }) };
  return { found };
}

// Client polling: database only. QPay forbids polling /v2/payment/check —
// the callback settles the request and this just reports the result.
export async function GET(req: Request) {
  const { found, error } = await ownRequest(req, new URL(req.url).searchParams.get("requestId") || "");
  if (error) return error;
  return NextResponse.json({ status: found.status, paid: found.status === "APPROVED" });
}

// "Төлбөр шалгах" button: one explicit QPay check, at most every 15s per request
// (covers a missed/unreachable callback).
export async function POST(req: Request) {
  let requestId = "";
  try { const body = await req.json(); if (typeof body?.requestId === "string") requestId = body.requestId; } catch {}
  const { found, error } = await ownRequest(req, requestId);
  if (error) return error;
  if (found.status === "APPROVED") return NextResponse.json({ status: "APPROVED", paid: true });
  if (!rateLimit(`qpay-check:${requestId}`, 1, 15_000)) {
    return NextResponse.json({ status: found.status, paid: false, error: "Түр хүлээгээд дахин шалгана уу." });
  }
  try {
    const { status } = await settleQPayRequest(requestId);
    return NextResponse.json({ status, paid: status === "APPROVED" });
  } catch (err) {
    console.error("[qpay] payment check failed", err);
    return NextResponse.json({ status: found.status, paid: false, error: "Төлбөр шалгахад алдаа гарлаа" }, { status: 502 });
  }
}
