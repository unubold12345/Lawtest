// Run: npx tsx --test src/lib/doublePayment.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { extraPayments } from "./doublePayment";

const p = (paymentId: string, amount = 39900) => ({ paymentId, amount });

test("the payment that opened access is not a duplicate", () => {
  assert.deepEqual(extraPayments([p("A")], "A"), []);
});

test("a payment on a replaced invoice is a duplicate", () => {
  assert.deepEqual(extraPayments([p("B")], "A"), [p("B")]);
});

test("a second payment on the same invoice is a duplicate", () => {
  assert.deepEqual(extraPayments([p("A"), p("B")], "A"), [p("B")]);
});

test("every payment is extra when access was opened without QPay", () => {
  assert.deepEqual(extraPayments([p("A")], null), [p("A")]);
});
