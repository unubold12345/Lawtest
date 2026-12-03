import { NextResponse } from "next/server";
import { rateLimit } from "@/lib/rateLimit";
import { settleLoggedInvoice, settleQPayRequest } from "@/lib/payments";

// QPay calls callback_url after a payment. The call itself is not trusted: the invoice is
// re-checked with POST /v2/payment/check before anything is granted.
// rid = payment request, iid = invoice log row (absent on invoices created before the log).
async function handle(req: Request) {
  const params = new URL(req.url).searchParams;
  const rid = params.get("rid") || "";
  const iid = params.get("iid") || "";
  if (!rid || rid.length > 64 || iid.length > 64) return new NextResponse("BAD_REQUEST", { status: 400 });
  if (!rateLimit(`qpay-callback:${rid}`, 10, 60_000)) return new NextResponse("TOO_MANY_REQUESTS", { status: 429 });
  try {
    let { status } = iid ? await settleLoggedInvoice(iid, rid) : await settleQPayRequest(rid);
    if (status === "NOT_FOUND" && iid) ({ status } = await settleQPayRequest(rid));
    if (status === "NOT_FOUND") return new NextResponse("NOT_FOUND", { status: 404 });
    return new NextResponse("SUCCESS", { status: 200 });
  } catch (error) {
    console.error("[qpay] callback settle failed", rid, error);
    return new NextResponse("ERROR", { status: 500 }); // non-2xx lets QPay retry
  }
}

export const GET = handle;
export const POST = handle;
