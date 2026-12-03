import { NextResponse } from "next/server";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { configuredKeys, keyAllowed, requestKey } from "@/lib/apiKeys";
import { rateLimit } from "@/lib/rateLimit";
import { SETTLE_LAG_MS, decodeCursor, encodeCursor, parseLimit, toFeedPayment } from "@/lib/lacertaFeed";

export const dynamic = "force-dynamic";

const NO_STORE = { "Cache-Control": "no-store, max-age=0" };

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

// GET ?after=<cursor>&limit=<1..500>
// Read-only payments feed for the Lacerta company workspace. Every order, oldest change
// first, buyers masked. LACERTA_FEED_KEY may be a comma-separated list for key rotation.
export async function GET(req: Request) {
  const keys = configuredKeys(process.env.LACERTA_FEED_KEY);
  if (keys.length === 0) return reply({ error: "not_configured" }, 503);

  const provided = requestKey(req);
  if (!keyAllowed(provided, keys)) return reply({ error: "unauthorized" }, 401);

  const keyId = createHash("sha256").update(provided).digest("hex").slice(0, 16);
  if (!rateLimit(`lacerta-feed:${keyId}`, 60, 60_000)) return reply({ error: "rate_limited" }, 429);

  const params = new URL(req.url).searchParams;
  const after = params.get("after");
  const cursor = after ? decodeCursor(after) : null;
  if (after && !cursor) return reply({ error: "invalid_cursor" }, 400);
  const limit = parseLimit(params.get("limit"));

  const rows = await prisma.paymentRequest.findMany({
    where: {
      updatedAt: { lte: new Date(Date.now() - SETTLE_LAG_MS) },
      ...(cursor
        ? { OR: [{ updatedAt: { gt: cursor.updatedAt } }, { updatedAt: cursor.updatedAt, id: { gt: cursor.id } }] }
        : {}),
    },
    orderBy: [{ updatedAt: "asc" }, { id: "asc" }],
    take: limit + 1,
    select: {
      id: true, status: true, provider: true, amount: true, planId: true, editionId: true,
      createdAt: true, decidedAt: true, updatedAt: true,
      user: { select: { phone: true, email: true, role: true } },
    },
  });

  const page = rows.slice(0, limit);
  const last = page[page.length - 1];
  return reply({
    source: "lexlab",
    currency: "MNT",
    generatedAt: new Date().toISOString(),
    payments: page.map(toFeedPayment),
    // An empty page hands back the cursor it was given, so the caller resumes from there.
    nextCursor: last ? encodeCursor(last.updatedAt, last.id) : after,
    hasMore: rows.length > limit,
  });
}
