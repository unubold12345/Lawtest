// Run: npx tsx --test src/lib/tokenSeal.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { seal, sealKey, unseal } from "./tokenSeal";

const key = sealKey("https://merchant.qpay.mn", "client", "secret");

test("a sealed value opens with the same key", () => {
  const sealed = seal('{"token":"abc"}', key);
  assert.equal(unseal(sealed, key), '{"token":"abc"}');
});

test("the sealed value does not contain the plain text and differs each time", () => {
  const a = seal("access-token-value", key);
  const b = seal("access-token-value", key);
  assert.notEqual(a, b);
  assert.ok(!Buffer.from(a, "base64").toString("latin1").includes("access-token-value"));
});

test("another key cannot open it", () => {
  const sealed = seal("abc", key);
  assert.equal(unseal(sealed, sealKey("https://merchant.qpay.mn", "client", "other-secret")), null);
  assert.equal(unseal(sealed, sealKey("https://merchant-sandbox.qpay.mn", "client", "secret")), null);
});

test("an altered or malformed value is rejected", () => {
  const raw = Buffer.from(seal("abc", key), "base64");
  raw[raw.length - 1] ^= 1;
  assert.equal(unseal(raw.toString("base64"), key), null);
  assert.equal(unseal("", key), null);
  assert.equal(unseal("not base64 at all", key), null);
});
