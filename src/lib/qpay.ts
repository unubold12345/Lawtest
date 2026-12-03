// QPay Merchant API V2 client (server only).
// Docs: https://developer.qpay.mn/mn/docs/merchant?version=2.0.0
// - Token: POST /v2/auth/token with Basic base64(client_id:client_secret).
//   `expires_in` is an absolute Unix timestamp (seconds), not a duration.
// - Reuse the token until it expires; on 401/403 drop it, fetch a new one and retry once.
// - Never trust a callback by itself: confirm with POST /v2/payment/check.
import "server-only";

const DEFAULT_BASE_URL = "https://merchant.qpay.mn";

export type QPayDeeplink = { name: string; description: string; logo: string; link: string };

export type QPayInvoice = {
  invoiceId: string;
  qrText: string;
  qrImage: string; // base64 PNG (no data: prefix)
  shortUrl: string | null;
  urls: QPayDeeplink[];
};

export type QPayPaymentCheck = {
  paidAmount: number;
  paid: { paymentId: string; amount: number }[];
  statuses: string[]; // payment_status of every payment row (NEW | FAILED | PAID | REFUNDED)
};

export class QPayError extends Error {
  // `code` is QPay's domain error in the body's `message`, e.g. PAYMENT_NOTFOUND, INVOICE_CODE_INVALID.
  constructor(message: string, readonly status?: number, readonly code?: string) {
    super(message);
    this.name = "QPayError";
  }
}

function config() {
  const clientId = process.env.QPAY_CLIENT_ID;
  const clientSecret = process.env.QPAY_CLIENT_SECRET;
  const invoiceCode = process.env.QPAY_INVOICE_CODE;
  if (!clientId || !clientSecret || !invoiceCode) throw new QPayError("QPay is not configured");
  const baseUrl = (process.env.QPAY_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, "");
  return { clientId, clientSecret, invoiceCode, baseUrl };
}

export function qpayConfigured(): boolean {
  return !!(process.env.QPAY_CLIENT_ID && process.env.QPAY_CLIENT_SECRET && process.env.QPAY_INVOICE_CODE);
}

// Per server instance. Serverless cold starts simply fetch a new token.
type TokenState = { token: string; expiresAt: number; refreshToken: string | null; refreshExpiresAt: number };
let cached: TokenState | null = null;
let inflight: Promise<string> | null = null;

// expires_in / refresh_expires_in are Unix timestamps in seconds.
function toMs(ts: unknown, fallbackMs: number) {
  return typeof ts === "number" && ts > 1e9 ? ts * 1000 : Date.now() + fallbackMs;
}

async function tokenCall(path: string, authorization: string): Promise<string> {
  const { baseUrl } = config();
  const res = await fetch(`${baseUrl}${path}`, {
    method: "POST",
    headers: { Authorization: authorization },
    cache: "no-store",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new QPayError(`QPay ${path} failed (${res.status})`, res.status);
  const data = await res.json() as { access_token?: string; expires_in?: number; refresh_token?: string; refresh_expires_in?: number };
  if (!data.access_token) throw new QPayError(`QPay ${path} returned no token`);
  cached = {
    token: data.access_token,
    expiresAt: toMs(data.expires_in, 3600_000) - 60_000, // renew a minute early
    refreshToken: data.refresh_token || null,
    refreshExpiresAt: toMs(data.refresh_expires_in, 0) - 60_000,
  };
  return data.access_token;
}

async function fetchToken(): Promise<string> {
  // Docs: don't request new tokens repeatedly — extend with the refresh token while it's valid.
  const prev = cached;
  if (prev?.refreshToken && prev.refreshExpiresAt > Date.now()) {
    try { return await tokenCall("/v2/auth/refresh", `Bearer ${prev.refreshToken}`); } catch {}
  }
  const { clientId, clientSecret } = config();
  return tokenCall("/v2/auth/token", `Basic ${Buffer.from(`${clientId}:${clientSecret}`).toString("base64")}`);
}

async function accessToken(): Promise<string> {
  if (cached && cached.expiresAt > Date.now()) return cached.token;
  if (!inflight) inflight = fetchToken().finally(() => { inflight = null; });
  return inflight;
}

async function request<T>(method: "GET" | "POST" | "DELETE", path: string, body?: unknown): Promise<T> {
  const { baseUrl } = config();
  for (let attempt = 0; attempt < 2; attempt++) {
    const token = await accessToken();
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, ...(body !== undefined ? { "Content-Type": "application/json" } : {}) },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: "no-store",
      signal: AbortSignal.timeout(20000),
    });
    if ((res.status === 401 || res.status === 403) && attempt === 0) {
      cached = null; // token may be revoked/expired early — retry once with a fresh one
      continue;
    }
    const text = await res.text();
    if (!res.ok) {
      let code: string | undefined;
      try { code = JSON.parse(text)?.message; } catch {}
      throw new QPayError(`QPay ${method} ${path} failed (${res.status}${code ? `: ${code}` : ""})`, res.status, code);
    }
    return (text ? JSON.parse(text) : {}) as T;
  }
  throw new QPayError("QPay authorization failed", 401);
}

export async function createInvoice(input: {
  senderInvoiceNo: string;
  receiverCode: string;
  description: string;
  amount: number;
  callbackUrl: string;
}): Promise<QPayInvoice> {
  const { invoiceCode } = config();
  const data = await request<{
    invoice_id?: string; qr_text?: string; qr_image?: string; qPay_shortUrl?: string;
    urls?: { name?: string; description?: string; logo?: string; link?: string }[];
  }>("POST", "/v2/invoice", {
    invoice_code: invoiceCode,
    sender_invoice_no: input.senderInvoiceNo,
    invoice_receiver_code: input.receiverCode,
    invoice_description: input.description.slice(0, 255),
    amount: input.amount,
    callback_url: input.callbackUrl,
  });
  if (!data.invoice_id || !data.qr_text) throw new QPayError("QPay invoice response is missing invoice_id/qr_text");
  return {
    invoiceId: data.invoice_id,
    qrText: data.qr_text,
    qrImage: data.qr_image || "",
    shortUrl: typeof data.qPay_shortUrl === "string" && data.qPay_shortUrl.startsWith("https://") ? data.qPay_shortUrl : null,
    urls: (data.urls || [])
      .filter((u) => typeof u.link === "string" && u.link)
      .map((u) => ({ name: u.name || "", description: u.description || u.name || "", logo: u.logo || "", link: u.link! })),
  };
}

// Docs: never poll this on a timer/cron — call it after the callback (or an explicit user check).
export async function checkInvoicePayment(invoiceId: string): Promise<QPayPaymentCheck> {
  let data: { rows?: { payment_id?: string | number; payment_status?: string; payment_amount?: string | number }[] };
  try {
    data = await request("POST", "/v2/payment/check", {
      object_type: "INVOICE",
      object_id: invoiceId,
      offset: { page_number: 1, page_limit: 100 },
    });
  } catch (error) {
    // 422 PAYMENT_NOTFOUND just means nothing has been paid on this invoice yet.
    if (error instanceof QPayError && error.code === "PAYMENT_NOTFOUND") return { paidAmount: 0, paid: [], statuses: [] };
    throw error;
  }
  const paid = (data.rows || [])
    .filter((r) => r.payment_status === "PAID" && r.payment_id != null)
    .map((r) => ({ paymentId: String(r.payment_id), amount: Number(r.payment_amount) || 0 }));
  // Count only rows QPay marks PAID (ignore NEW/FAILED/REFUNDED and the aggregate paid_amount).
  const statuses = (data.rows || []).map((r) => String(r.payment_status || "")).filter(Boolean);
  return { paidAmount: paid.reduce((sum, p) => sum + p.amount, 0), paid, statuses };
}

export async function cancelInvoice(invoiceId: string): Promise<void> {
  await request("DELETE", `/v2/invoice/${encodeURIComponent(invoiceId)}`);
}
