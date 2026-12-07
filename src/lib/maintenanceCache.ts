// Shared copy of the maintenance switch, kept in Vercel's Runtime Cache.
// The proxy runs on every request, crawlers included. Reading the switch from Postgres there
// kept the database awake around the clock, so the proxy reads this copy and only asks
// Postgres when the copy is missing (first request in a region, or after an admin flips it).
// No prisma or "server-only" import: the proxy loads this module. Outside Vercel, getCache()
// falls back to an in-memory cache, so local development works unchanged.
import { getCache, waitUntil } from "@vercel/functions";

const KEY = "maintenance";
const TAG = "maintenance";
const TTL_SECONDS = 86_400;
// A request that read the old value from Postgres just before the switch changed may store
// it just after the first expiry. The second expiry clears that.
const SECOND_EXPIRY_MS = 3_000;

type Stored = { on: boolean };

function cache() {
  // The Runtime Cache is shared by every project of a Hobby team, hence the namespace.
  return getCache({ namespace: "lexlab" });
}

export type MaintenanceSources = {
  readShared: () => Promise<boolean | null>;
  writeShared: (on: boolean) => Promise<void>;
  readDatabase: () => Promise<boolean>;
};

// The shared copy answers when it can. Postgres is asked only on a miss, and its answer is
// stored for the requests that follow.
export async function resolveMaintenance(sources: MaintenanceSources): Promise<boolean> {
  const shared = await sources.readShared();
  if (shared !== null) return shared;
  const on = await sources.readDatabase();
  await sources.writeShared(on);
  return on;
}

// null = no usable copy (never stored, expired, or the cache is unreachable).
export async function readSharedMaintenance(): Promise<boolean | null> {
  try {
    const hit = (await cache().get(KEY)) as Stored | null | undefined;
    return typeof hit?.on === "boolean" ? hit.on : null;
  } catch (error) {
    console.error("[maintenance] shared copy unreadable", error);
    return null;
  }
}

// Best effort: without the copy the next request simply asks Postgres again.
export async function writeSharedMaintenance(on: boolean): Promise<void> {
  try {
    await cache().set(KEY, { on } satisfies Stored, { ttl: TTL_SECONDS, tags: [TAG], name: "maintenance-flag" });
  } catch (error) {
    console.error("[maintenance] shared copy not stored", error);
  }
}

// Call after the switch changes in Postgres. Throws if the copies could not be dropped, so
// the admin sees the failure instead of a switch that silently did nothing.
export async function expireSharedMaintenance(): Promise<void> {
  await cache().expireTag(TAG);
  waitUntil(
    new Promise<void>((resolve) => setTimeout(resolve, SECOND_EXPIRY_MS))
      .then(() => cache().expireTag(TAG))
      .catch((error) => console.error("[maintenance] second expiry failed", error)),
  );
}
