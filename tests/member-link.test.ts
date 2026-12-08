import assert from "node:assert/strict";
import test from "node:test";
import { isMembersOnlyPath, memberHref, returnPath } from "../src/lib/memberLink";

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

test("the whole 2026 section is members-only, nothing else is", () => {
  for (const path of ["/exams/lawyer/2026", "/exams/lawyer/2026/", "/exams/lawyer/2026/quiz", "/exams/lawyer/2026/browse/unanswered"]) {
    assert.equal(isMembersOnlyPath(path), true, path);
  }
  for (const path of ["/", "/exams", "/exams/lawyer", "/exams/lawyer/20261", "/plans/lawyer-2026-full", "/login", "/api/questions"]) {
    assert.equal(isMembersOnlyPath(path), false, path);
  }
});

test("the return address keeps the visitor's query and drops the internal one", () => {
  assert.equal(returnPath("/exams/lawyer/2026", ""), "/exams/lawyer/2026");
  assert.equal(returnPath("/exams/lawyer/2026/quiz", "?main=1&_rsc=abc12"), "/exams/lawyer/2026/quiz?main=1");
  assert.equal(returnPath("/exams/lawyer/2026/v2", "?_rsc=abc12"), "/exams/lawyer/2026/v2");
});
