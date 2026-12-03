// Payments feed for the Lacerta company workspace (GET /api/lacerta/payments).
// Pure mapping only: no prisma or server-only imports, so it runs under `npx tsx --test`.
import { getEdition, getPlan } from "./catalog";

export type FeedStatus = "paid" | "pending" | "failed" | "cancelled" | "refunded";

export type FeedPayment = {
  id: string;
  product: string;
  amount: number;
  currency: "MNT";
  status: FeedStatus;
  method: "qpay" | "bank_transfer" | "card" | "mock" | "other";
  test: boolean;
  buyer: string | null;
  createdAt: string;
  paidAt: string | null;
  updatedAt: string;
};

export type FeedRequestRow = {
  id: string;
  status: string;
  provider: string;
  amount: number;
  planId: string;
  editionId: string;
  createdAt: Date;
  decidedAt: Date | null;
  updatedAt: Date;
  user: { phone: string | null; email: string | null; role: string } | null;
};

// Rows changed this recently are held back, so a slow transaction can't commit
// "behind" a cursor that has already moved past it.
export const SETTLE_LAG_MS = 10_000;

const DEFAULT_LIMIT = 200;
const MAX_LIMIT = 500;

// Only enough to tell buyers apart; full contacts never leave Lexlab.
export function maskBuyer(phone: string | null, email: string | null): string | null {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.length >= 4) return `${digits.slice(0, 2)}${"*".repeat(digits.length - 4)}${digits.slice(-2)}`;
  const at = (email || "").indexOf("@");
  if (at > 0) return `${email![0]}***${email!.slice(at)}`;
  return null;
}

const STATUS: Record<string, FeedStatus> = { APPROVED: "paid", PENDING: "pending", REJECTED: "cancelled" };
const METHOD: Record<string, FeedPayment["method"]> = { QPAY: "qpay", MANUAL: "bank_transfer" };

export function toFeedPayment(row: FeedRequestRow): FeedPayment {
  const status = STATUS[row.status] ?? "pending";
  const edition = getEdition(row.editionId);
  const plan = getPlan(row.planId);
  return {
    id: row.id,
    product: `${edition?.examTitle ?? row.editionId} · ${plan?.title ?? row.planId}`,
    amount: row.amount,
    currency: "MNT",
    status,
    method: METHOD[row.provider] ?? "other",
    // Admins buy through the real checkout to test it: the owner's own money, not sales.
    test: row.user?.role === "ADMIN",
    buyer: row.user ? maskBuyer(row.user.phone, row.user.email) : null,
    createdAt: row.createdAt.toISOString(),
    paidAt: status === "paid" ? (row.decidedAt ?? row.createdAt).toISOString() : null,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function encodeCursor(updatedAt: Date, id: string): string {
  return Buffer.from(`${updatedAt.toISOString()}|${id}`, "utf8").toString("base64url");
}

export function decodeCursor(cursor: string): { updatedAt: Date; id: string } | null {
  if (!cursor) return null;
  const text = Buffer.from(cursor, "base64url").toString("utf8");
  const bar = text.indexOf("|");
  if (bar < 0) return null;
  const iso = text.slice(0, bar);
  const id = text.slice(bar + 1);
  const updatedAt = new Date(iso);
  if (!id || Number.isNaN(updatedAt.getTime()) || updatedAt.toISOString() !== iso) return null;
  return { updatedAt, id };
}

export function parseLimit(raw: string | null): number {
  const n = Number(raw);
  if (raw === null || raw.trim() === "" || !Number.isFinite(n)) return DEFAULT_LIMIT;
  return Math.min(MAX_LIMIT, Math.max(1, Math.floor(n)));
}
