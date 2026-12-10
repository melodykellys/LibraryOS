import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { parseQuestionJson, validateQuestionFile } from "./questions.js";

test("accepts the provided Mathematics question file", async () => {
  const buffer = await readFile(new URL("../../Mathematics.json", import.meta.url));
  const parsed = parseQuestionJson(buffer);
  const result = validateQuestionFile(parsed, "Mathematics");

  assert.equal(result.ok, true);
  if (result.ok) {
    assert.equal(result.value.questionCount, 1000);
    assert.equal(result.value.subject, "Mathematics");
  }
});

test("reports invalid question numbers and duplicate IDs", () => {
  const questions = Array.from({ length: 700 }, (_, index) => ({
    id: index === 1 ? 0 : index,
    question: "Question",
    options: ["A", "B", "C", "D"],
    answer: "A",
    topic: "Topic",
    difficulty: "Easy",
  }));
  questions[2]!.options = [];

  const result = validateQuestionFile(questions, "Mathematics");

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.deepEqual(result.failure.invalidQuestions, [3]);
    assert.deepEqual(result.failure.duplicates, ["0"]);
  }
});

test("rejects malformed UTF-8 rather than silently replacing bytes", () => {
  assert.throws(() => parseQuestionJson(Buffer.from([0xc3, 0x28])), TypeError);
});
