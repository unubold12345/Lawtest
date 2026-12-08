import assert from "node:assert/strict";
import test from "node:test";
import { memberHref } from "../src/lib/memberLink";

test("a signed-in visitor goes straight to the page", () => {
  assert.equal(memberHref("/exams/lawyer/2026", "authenticated"), "/exams/lawyer/2026");
});

test("a guest is sent to login and returned to the page afterwards", () => {
  const href = memberHref("/exams/lawyer/2026", "unauthenticated");
  assert.equal(href, "/login?next=%2Fexams%2Flawyer%2F2026");
  assert.equal(new URL(href, "https://example.test").searchParams.get("next"), "/exams/lawyer/2026");
});

test("a visitor whose session is still loading is treated as a guest", () => {
  assert.equal(memberHref("/exams/lawyer/2026", "loading"), "/login?next=%2Fexams%2Flawyer%2F2026");
});

test("a destination with its own query string survives the round trip", () => {
  const href = memberHref("/exams/lawyer/2026/quiz?main=1&sub=2", "unauthenticated");
  assert.equal(new URL(href, "https://example.test").searchParams.get("next"), "/exams/lawyer/2026/quiz?main=1&sub=2");
});
