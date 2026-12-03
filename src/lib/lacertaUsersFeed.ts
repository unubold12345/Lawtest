// Users feed for the Lacerta company workspace (GET /api/lacerta/users).
// Pure mapping only: no prisma or server-only imports, so it runs under `npx tsx --test`.
// Unlike the payments feed, contacts go out in full: the owner chose to see them in Lacerta,
// where only the workspace's admins can open the list. Passwords and sessions never leave.
import { getEdition, getPlan, LEGACY_EDITION_ID, LEGACY_PLAN_ID } from "./catalog";

export type FeedAccess = { product: string; grantedAt: string };

export type FeedUser = {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  role: "admin" | "user";
  access: FeedAccess[];
  createdAt: string;
};

export type FeedUserRow = {
  id: string;
  name: string | null;
  phone: string | null;
  email: string | null;
  role: string;
  paidAt: Date | null;
  createdAt: Date;
  entitlements: { editionId: string; planId: string; grantedAt: Date }[];
};

// Phone sign-ups get a made-up address so the email column stays unique; it is not a contact.
export function realEmail(email: string | null): string | null {
  return email && !email.endsWith("@phone.local") ? email : null;
}

function productName(editionId: string, planId: string): string {
  const edition = getEdition(editionId);
  const plan = getPlan(planId);
  return `${edition?.examTitle ?? editionId} · ${plan?.title ?? planId}`;
}

export function toFeedUser(row: FeedUserRow): FeedUser {
  const access = row.entitlements.map((grant) => ({
    product: productName(grant.editionId, grant.planId),
    grantedAt: grant.grantedAt.toISOString(),
  }));
  // Before per-exam entitlements, paidAt alone opened the original exam.
  if (row.paidAt && !row.entitlements.some((grant) => grant.editionId === LEGACY_EDITION_ID)) {
    access.unshift({ product: productName(LEGACY_EDITION_ID, LEGACY_PLAN_ID), grantedAt: row.paidAt.toISOString() });
  }
  return {
    id: row.id,
    name: row.name?.trim() || null,
    phone: row.phone,
    email: realEmail(row.email),
    role: row.role === "ADMIN" ? "admin" : "user",
    access,
    createdAt: row.createdAt.toISOString(),
  };
}
