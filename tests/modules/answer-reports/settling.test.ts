import { describe, expect, it } from "vitest";
import type { AnswerType } from "../../../src/modules/answer-collection/schema.js";
import { ratesAsRunsWereAdded } from "../../../src/modules/answer-reports/settling.js";
import { settlingAsText } from "../../../src/modules/answer-reports/text.js";

const brand = { name: "Acme", site: "acme.example" };

function answer(run: number, namesAcme: boolean): AnswerType {
  return {
    id: `ask--run-${run}`,
    question: "Who cleans offices?",
    provider: "practice",
    model: "model",
    modelReported: "model-v1",
    wayOfAsking: "live",
    pageSet: null,
    webSearch: true,
    collectedThrough: "api",
    run,
    askedAt: "2026-12-16T10:00:00.000Z",
    status: "answered",
    answer: namesAcme ? "Acme." : "Bolt.",
    searches: [],
    sourcesRead: [],
    citedUrls: namesAcme ? ["https://acme.example/"] : [],
    reasoningSummary: "",
    error: null,
  };
}

describe("the rate as runs were added", () => {
  it("is read after every ten runs, in run order", () => {
    const answersOutOfOrder = Array.from({ length: 30 }, (_, index) =>
      answer(index + 1, index < 10 || index >= 25),
    ).reverse();
    const [settling] = ratesAsRunsWereAdded(answersOutOfOrder, brand);
    expect(settling.readings).toEqual([
      { runs: 10, namedRate: 1, citedRate: 1 },
      { runs: 20, namedRate: 0.5, citedRate: 0.5 },
      { runs: 30, namedRate: 0.5, citedRate: 0.5 },
    ]);
  });

  it("ends with a reading of every run when the count is not a multiple of ten", () => {
    const answers = Array.from({ length: 14 }, (_, index) =>
      answer(index + 1, index % 2 === 0),
    );
    const [settling] = ratesAsRunsWereAdded(answers, brand);
    expect(settling.readings.map((reading) => reading.runs)).toEqual([10, 14]);
  });

  it("reads as a short table", () => {
    const answers = Array.from({ length: 10 }, (_, index) =>
      answer(index + 1, index < 3),
    );
    expect(settlingAsText(ratesAsRunsWereAdded(answers, brand))).toBe(
      'Rate as runs were added, for "Who cleans offices?" asked of practice model:\n  after 10 runs: named in 30%, cited in 30%',
    );
  });
});
