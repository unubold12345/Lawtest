// Run: npx tsx --test src/lib/lacertaUsersFeed.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { LEGACY_EDITION_ID, LEGACY_PLAN_ID } from "./catalog";
import { realEmail, toFeedUser, type FeedUserRow } from "./lacertaUsersFeed";

function row(over: Partial<FeedUserRow>): FeedUserRow {
  return {
    id: "u1",
    name: "Бат",
    phone: "99112234",
    email: "bat@gmail.com",
    role: "USER",
    paidAt: null,
    createdAt: new Date("2026-11-20T04:00:00Z"),
    entitlements: [],
    ...over,
  };
}

test("realEmail drops the placeholder address phone sign-ups get", () => {
  assert.equal(realEmail("bat@gmail.com"), "bat@gmail.com");
  assert.equal(realEmail("97699112234@phone.local"), null);
  assert.equal(realEmail("97699112234-1733200000000@phone.local"), null);
  assert.equal(realEmail(null), null);
});

test("toFeedUser sends full contacts, role and join date", () => {
  const user = toFeedUser(row({ role: "ADMIN" }));
  assert.deepEqual(user, {
    id: "u1",
    name: "Бат",
    phone: "99112234",
    email: "bat@gmail.com",
    role: "admin",
    access: [],
    createdAt: "2026-11-20T04:00:00.000Z",
  });
});

test("toFeedUser lists each exam the user can open, with when it was granted", () => {
  const user = toFeedUser(row({
    email: "99112234@phone.local",
    entitlements: [{ editionId: "lawyer-2026", planId: "lawyer-2026-full", grantedAt: new Date("2026-12-03T06:00:41Z") }],
  }));
  assert.equal(user.email, null);
  assert.deepEqual(user.access, [
    { product: "Хуульчийн мэргэжлийн шалгалт · 2026 · Бүтэн эрх", grantedAt: "2026-12-03T06:00:41.000Z" },
  ]);
});

test("toFeedUser counts the old paidAt flag as access to the original exam", () => {
  const paidAt = new Date("2026-10-01T00:00:00Z");
  const legacyOnly = toFeedUser(row({ paidAt }));
  assert.equal(legacyOnly.access.length, 1);
  assert.equal(legacyOnly.access[0].grantedAt, "2026-10-01T00:00:00.000Z");

  // Already listed as an entitlement: not listed twice.
  const both = toFeedUser(row({
    paidAt,
    entitlements: [{ editionId: LEGACY_EDITION_ID, planId: LEGACY_PLAN_ID, grantedAt: paidAt }],
  }));
  assert.equal(both.access.length, 1);
});
