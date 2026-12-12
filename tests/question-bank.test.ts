import assert from "node:assert/strict";
import test from "node:test";
import { MAIN_EXAM_TOTAL, pickMainExamRows } from "../src/lib/mainExam";
import { indexMainName, isOpenBank, rowInPool } from "../src/lib/questionIndex";
import { buildIndex } from "../src/lib/questionIndexServer";
import { loadQuestions } from "../src/lib/questions";

// No database here: the whole bank, answers included, has to come from the data/*.json files.
const { questions } = loadQuestions();
const index = buildIndex();

test("every answer in the files is one of the question's own options", () => {
  for (const q of questions) {
    if (q.answer === undefined || q.answer === null) continue;
    const n = q.answer as number;
    assert.ok(Number.isInteger(n) && n >= 0 && n < q.options.length, `${q.source} ${q.id}: ${q.answer}`);
  }
});

test("in the book's answered banks (folders 1–4) the key is always d", () => {
  const answered = questions.filter((q) => /^[1-4]\. /.test(q.category ?? ""));
  assert.ok(answered.length > 0);
  assert.deepEqual(answered.filter((q) => q.answer !== 3 || q.options.length !== 4).map((q) => q.id), []);
});

test("«Хариултгүй» banks stay on the unanswered page, with their answers read from the files", () => {
  const open = index.rows.filter((r) => isOpenBank(indexMainName(index, r)));
  assert.ok(open.some((r) => r[3] === 1));
  for (const r of index.rows) {
    const inOpenBank = isOpenBank(indexMainName(index, r));
    assert.equal(rowInPool(r, "answered"), !inOpenBank && r[3] === 1, r[0]);
    assert.equal(rowInPool(r, "unanswered"), !rowInPool(r, "answered"), r[0]);
  }
});

test("the main exam draws from both pools and every picked question has an answer", () => {
  const picked = pickMainExamRows(index.rows, index);
  assert.equal(picked.length, MAIN_EXAM_TOTAL);
  assert.equal(new Set(picked.map((r) => r[0])).size, MAIN_EXAM_TOTAL);
  assert.ok(picked.every((r) => r[3] === 1));
  assert.ok(picked.some((r) => rowInPool(r, "answered")) && picked.some((r) => rowInPool(r, "unanswered")));
});
