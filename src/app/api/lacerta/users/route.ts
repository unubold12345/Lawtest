import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { configuredKeys, keyAllowed, requestKey } from "@/lib/apiKeys";
import { rateLimit } from "@/lib/rateLimit";
import { decodeCursor, encodeCursor, parseLimit } from "@/lib/lacertaFeed";
import { toFeedUser } from "@/lib/lacertaUsersFeed";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

// GET ?after=<cursor>&limit=<1..500>
// Read-only list of Lexlab's users for the Lacerta company workspace, oldest sign-up first,
// with full contacts and the exams each user can open. Same key as the payments feed.
export async function GET(req: Request) {
  const keys = configuredKeys(process.env.LACERTA_FEED_KEY);
  if (keys.length === 0) return reply({ error: "not_configured" }, 503);

  const provided = requestKey(req);
  if (!keyAllowed(provided, keys)) return reply({ error: "unauthorized" }, 401);

  const keyId = createHash("sha256").update(provided).digest("hex").slice(0, 16);
  if (!rateLimit(`lacerta-users:${keyId}`, 60, 60_000)) return reply({ error: "rate_limited" }, 429);

  const params = new URL(req.url).searchParams;
  const after = params.get("after");
  const cursor = after ? decodeCursor(after) : null;
  if (after && !cursor) return reply({ error: "invalid_cursor" }, 400);
  const limit = parseLimit(params.get("limit"));

  const rows = await prisma.user.findMany({
    where: cursor
      ? { OR: [{ createdAt: { gt: cursor.updatedAt } }, { createdAt: cursor.updatedAt, id: { gt: cursor.id } }] }
      : {},
    orderBy: [{ createdAt: "asc" }, { id: "asc" }],
    take: limit + 1,
    select: {
      id: true, name: true, phone: true, email: true, role: true, paidAt: true, createdAt: true,
      entitlements: { select: { editionId: true, planId: true, grantedAt: true }, orderBy: { grantedAt: "asc" } },
    },
  });

  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return reply({
    source: "lexlab",
    generatedAt: new Date().toISOString(),
    users: page.map(toFeedUser),
    nextCursor: last ? encodeCursor(last.createdAt, last.id) : after,
    hasMore: rows.length > limit,
  });
}
