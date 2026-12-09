export interface ValidatedQuestionFile {
  questionCount: number;
  subject: string;
}

export interface QuestionValidationFailure {
  error: string;
  invalidQuestions?: number[];
  duplicates?: string[];
}

export type QuestionValidation =
  | { ok: true; value: ValidatedQuestionFile }
  | { ok: false; failure: QuestionValidationFailure };

const MIN_QUESTION_COUNT = 700;
const validAnswers = new Set(["A", "B", "C", "D"]);

export function validateQuestionFile(
  input: unknown,
  subject: string,
): QuestionValidation {
  if (!Array.isArray(input)) {
    return { ok: false, failure: { error: "JSON must contain a question array" } };
  }

  const invalidQuestions: number[] = [];
  const duplicateIds = new Set<string>();
  const seenIds = new Set<string>();

  input.forEach((question: unknown, index: number) => {
    if (!question || typeof question !== "object" || Array.isArray(question)) {
      invalidQuestions.push(index + 1);
      return;
    }

    const item = question as Record<string, unknown>;
    const validId =
      (typeof item.id === "string" && item.id.trim().length > 0) ||
      (typeof item.id === "number" && Number.isFinite(item.id));
    const normalizedId = validId ? String(item.id) : "";
    const validOptions =
      Array.isArray(item.options) &&
      item.options.length === 4 &&
      item.options.every((option) => typeof option === "string" && option.trim().length > 0);

    const isValid =
      validId &&
      typeof item.question === "string" &&
      item.question.trim().length > 0 &&
      validOptions &&
      typeof item.answer === "string" &&
      validAnswers.has(item.answer) &&
      typeof item.topic === "string" &&
      item.topic.trim().length > 0 &&
      typeof item.difficulty === "string" &&
      item.difficulty.trim().length > 0;

    if (!isValid) {
      invalidQuestions.push(index + 1);
    }

    if (validId) {
      if (seenIds.has(normalizedId)) {
        duplicateIds.add(normalizedId);
      } else {
        seenIds.add(normalizedId);
      }
    }
  });

  if (input.length < MIN_QUESTION_COUNT) {
    return {
      ok: false,
      failure: {
        error: `At least ${MIN_QUESTION_COUNT} questions are required; found ${input.length}`,
        ...(invalidQuestions.length > 0 ? { invalidQuestions } : {}),
        ...(duplicateIds.size > 0 ? { duplicates: [...duplicateIds] } : {}),
      },
    };
  }

  if (invalidQuestions.length > 0 || duplicateIds.size > 0) {
    return {
      ok: false,
      failure: {
        error: "Validation failed",
        ...(invalidQuestions.length > 0 ? { invalidQuestions } : {}),
        ...(duplicateIds.size > 0 ? { duplicates: [...duplicateIds] } : {}),
      },
    };
  }

  return {
    ok: true,
    value: { questionCount: input.length, subject },
  };
}

export function parseQuestionJson(buffer: Buffer): unknown {
  const text = new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  return JSON.parse(text) as unknown;
}
