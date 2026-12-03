// Run: npx tsx --test src/lib/lacertaFeed.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { decodeCursor, encodeCursor, maskBuyer, parseLimit, toFeedPayment, type FeedRequestRow } from "./lacertaFeed";

function row(over: Partial<FeedRequestRow>): FeedRequestRow {
  return {
    id: "pr1",
    status: "APPROVED",
    provider: "QPAY",
    amount: 39900,
    planId: "lawyer-2026-full",
    editionId: "lawyer-2026",
    createdAt: new Date("2026-12-03T05:58:10Z"),
    decidedAt: null,
    updatedAt: new Date("2026-12-03T06:00:41Z"),
    user: { phone: "99112234", email: "u@x.mn", role: "USER" },
    ...over,
  };
}

test("maskBuyer masks phones and emails", () => {
  assert.equal(maskBuyer("99112234", null), "99****34");
  assert.equal(maskBuyer(null, "user@gmail.com"), "u***@gmail.com");
  assert.equal(maskBuyer("99112234", "user@gmail.com"), "99****34");
  assert.equal(maskBuyer(null, null), null);
  assert.equal(maskBuyer("12", null), null);
});

test("toFeedPayment maps an approved QPay order", () => {
  const p = toFeedPayment(row({ status: "APPROVED", provider: "QPAY", decidedAt: new Date("2026-12-03T06:00:41Z") }));
  assert.equal(p.status, "paid");
  assert.equal(p.method, "qpay");
  assert.equal(p.paidAt, "2026-12-03T06:00:41.000Z");
  assert.equal(p.product, "Хуульчийн мэргэжлийн шалгалт · 2026 · Бүтэн эрх");
  assert.equal(p.id, "pr1");
  assert.equal(p.test, false);
  assert.equal(p.currency, "MNT");
  assert.equal(p.amount, 39900);
  assert.equal(p.buyer, "99****34");
  assert.equal(p.createdAt, "2026-12-03T05:58:10.000Z");
  assert.equal(p.updatedAt, "2026-12-03T06:00:41.000Z");
});

test("approved without decidedAt falls back to createdAt", () => {
  assert.equal(toFeedPayment(row({ status: "APPROVED", decidedAt: null })).paidAt, row({}).createdAt.toISOString());
});

test("pending and rejected map, manual is bank_transfer", () => {
  assert.equal(toFeedPayment(row({ status: "PENDING" })).status, "pending");
  assert.equal(toFeedPayment(row({ status: "PENDING" })).paidAt, null);
  assert.equal(toFeedPayment(row({ status: "REJECTED" })).status, "cancelled");
  assert.equal(toFeedPayment(row({ provider: "MANUAL" })).method, "bank_transfer");
});

test("admin buyers are test payments", () => {
  assert.equal(toFeedPayment(row({ user: { phone: "99112234", email: "a@b.mn", role: "ADMIN" } })).test, true);
  assert.equal(toFeedPayment(row({ user: null })).buyer, null);
});

test("unknown plan or edition falls back to ids", () => {
  assert.equal(toFeedPayment(row({ planId: "x-plan", editionId: "x-ed" })).product, "x-ed · x-plan");
});

test("cursor round-trips and rejects junk", () => {
  const at = new Date("2026-12-03T06:00:41.123Z");
  assert.deepEqual(decodeCursor(encodeCursor(at, "pr1")), { updatedAt: at, id: "pr1" });
  assert.equal(decodeCursor("not-a-cursor"), null);
  assert.equal(decodeCursor(""), null);
});

test("parseLimit clamps", () => {
  assert.equal(parseLimit(null), 200);
  assert.equal(parseLimit("0"), 1);
  assert.equal(parseLimit("9999"), 500);
  assert.equal(parseLimit("abc"), 200);
});
