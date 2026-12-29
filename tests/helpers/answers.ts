import type { AnswerType } from "../../src/modules/answer-collection/schema.js";

export function answerWith(overrides: Partial<AnswerType> = {}): AnswerType {
  return {
    id: `ask--run-${overrides.run ?? 1}`,
    question: "Who cleans offices in Dallas?",
    provider: "practice",
    model: "model",
    modelReported: "model-v1",
    wayOfAsking: "live",
    pageSet: null,
    webSearch: true,
    collectedThrough: "api",
    run: 1,
    askedAt: "2026-12-16T10:00:00.000Z",
    status: "answered",
    answer: "Bolt is a good choice.",
    searches: [],
    sourcesRead: [],
    citedUrls: [],
    reasoningSummary: "",
    error: null,
    ...overrides,
  };
}
