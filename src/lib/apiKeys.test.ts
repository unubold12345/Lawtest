// Run: npx tsx --test src/lib/apiKeys.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import { configuredKeys, keyAllowed, requestKey } from "./apiKeys";

test("configuredKeys splits and trims", () => {
  assert.deepEqual(configuredKeys(" a , b,,"), ["a", "b"]);
  assert.deepEqual(configuredKeys(undefined), []);
});

test("requestKey reads x-api-key then bearer", () => {
  assert.equal(requestKey(new Request("http://x", { headers: { "x-api-key": "k1" } })), "k1");
  assert.equal(requestKey(new Request("http://x", { headers: { authorization: "Bearer k2" } })), "k2");
  assert.equal(requestKey(new Request("http://x")), "");
});

test("keyAllowed matches exactly", () => {
  assert.equal(keyAllowed("k1", ["k0", "k1"]), true);
  assert.equal(keyAllowed("k", ["k1"]), false);
  assert.equal(keyAllowed("", ["k1"]), false);
});
