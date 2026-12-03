import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { requireAdmin } from "@/lib/admin";
import { rateLimit } from "@/lib/rateLimit";
import { getEdition, getPlan } from "@/lib/catalog";
import { settleLoggedInvoice } from "@/lib/payments";

export const dynamic = "force-dynamic";

const STATUSES = ["PAID", "UNPAID", "FAILED", "CANCELLED", "CREATING"] as const;
const PAGE_SIZE = 30;

// GET ?status=PAID|UNPAID|FAILED|CANCELLED (omit for all) &page=1
// Every QPay invoice ever created (or attempted), newest first, with the buyer.
export async function GET(req: Request) {
  const check = await requireAdmin();
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status });
  const sp = new URL(req.url).searchParams;
  const status = sp.get("status") || "";
  const page = Math.max(1, Math.min(1000, Number(sp.get("page")) || 1));
  const where = (STATUSES as readonly string[]).includes(status) ? { status } : {};

  const [rows, total, grouped, paidSum] = await Promise.all([
    prisma.qPayInvoiceLog.findMany({ where, orderBy: { createdAt: "desc" }, skip: (page - 1) * PAGE_SIZE, take: PAGE_SIZE }),
    prisma.qPayInvoiceLog.count({ where }),
    prisma.qPayInvoiceLog.groupBy({ by: ["status"], _count: { _all: true } }),
    prisma.qPayInvoiceLog.aggregate({ where: { status: "PAID" }, _sum: { paidAmount: true } }),
  ]);
  const users = await prisma.user.findMany({
    where: { id: { in: [...new Set(rows.map((row) => row.userId))] } },
    select: { id: true, name: true, phone: true, email: true },
  });
  const byId = new Map(users.map((user) => [user.id, user]));

  return NextResponse.json({
    invoices: rows.map((row) => ({
      ...row,
      user: byId.get(row.userId) ?? null,
      planTitle: getPlan(row.planId)?.title ?? row.planId,
      editionTitle: getEdition(row.editionId)?.title ?? row.editionId,
    })),
    total,
    page,
    pageSize: PAGE_SIZE,
    counts: Object.fromEntries(grouped.map((group) => [group.status, group._count._all])),
    paidTotal: paidSum._sum.paidAmount ?? 0,
  });
}

// POST { id }: ask QPay about one logged invoice now (e.g. a missed callback). If it was paid in
// full, the buyer's access is opened the same way the callback would.
export async function POST(req: Request) {
  const check = await requireAdmin();
  if (!check.ok) return NextResponse.json({ error: check.error }, { status: check.status });
  let id = "";
  try { const body = await req.json(); if (typeof body?.id === "string") id = body.id; } catch {}
  if (!id || id.length > 64) return NextResponse.json({ error: "id шаардлагатай" }, { status: 400 });
  if (!rateLimit(`admin-qpay-check:${id}`, 1, 10_000)) return NextResponse.json({ error: "Түр хүлээгээд дахин шалгана уу." }, { status: 429 });
  try {
    const { status } = await settleLoggedInvoice(id);
    if (status === "NOT_FOUND") return NextResponse.json({ error: "Нэхэмжлэх олдсонгүй" }, { status: 404 });
    const invoice = await prisma.qPayInvoiceLog.findUnique({ where: { id } });
    return NextResponse.json({ requestStatus: status, invoice });
  } catch (error) {
    console.error("[qpay] admin invoice check failed", id, error);
    return NextResponse.json({ error: "QPay-ээс шалгаж чадсангүй" }, { status: 502 });
  }
}
