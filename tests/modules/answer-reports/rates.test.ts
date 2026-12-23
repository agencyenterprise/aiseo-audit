import { describe, expect, it } from "vitest";
import type { AnswerType } from "../../../src/modules/answer-collection/schema.js";
import { brandRates } from "../../../src/modules/answer-reports/rates.js";

const brand = { name: "Acme", site: "acme.example" };

function answer(run: number, overrides: Partial<AnswerType> = {}): AnswerType {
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
    answer: "Bolt is a good choice.",
    searches: [],
    sourcesRead: [],
    citedUrls: [],
    reasoningSummary: "",
    error: null,
    ...overrides,
  };
}

describe("how often the brand is named and cited", () => {
  it("is the share of answered runs, per question and assistant", () => {
    const [rate] = brandRates(
      [
        answer(1, { answer: "Acme and Bolt both clean offices." }),
        answer(2, {
          answer: "Try acme first.",
          citedUrls: ["https://www.acme.example/offices"],
        }),
        answer(3),
        answer(4, { citedUrls: ["https://lists.example/acme-review"] }),
      ],
      brand,
    );
    expect(rate).toMatchObject({
      question: "Who cleans offices?",
      provider: "practice",
      model: "model",
      modelsReported: ["model-v1"],
      runsAnswered: 4,
      runsThatNamedTheBrand: 2,
      runsThatCitedTheBrand: 1,
      namedRate: 0.5,
      citedRate: 0.25,
    });
  });

  it("does not count a name inside another word", () => {
    const [rate] = brandRates(
      [answer(1, { answer: "Acmeville has many cleaners." }), answer(2)],
      brand,
    );
    expect(rate.runsThatNamedTheBrand).toBe(0);
  });

  it("is never given for a single run", () => {
    const [rate] = brandRates([answer(1, { answer: "Acme." })], brand);
    expect(rate.runsThatNamedTheBrand).toBe(1);
    expect(rate.namedRate).toBeNull();
    expect(rate.citedRate).toBeNull();
  });

  it("leaves failed runs out of the rate and counts them", () => {
    const [rate] = brandRates(
      [
        answer(1, { answer: "Acme." }),
        answer(2, { answer: "Acme." }),
        answer(3, { status: "failed", answer: "", error: "busy" }),
      ],
      brand,
    );
    expect(rate.runsAnswered).toBe(2);
    expect(rate.runsThatFailed).toBe(1);
    expect(rate.namedRate).toBe(1);
  });

  it("keeps answers collected in different ways apart", () => {
    const rates = brandRates(
      [
        answer(1),
        answer(2),
        answer(3, { webSearch: false }),
        answer(4, { collectedThrough: "app" }),
        answer(5, { model: "other-model" }),
        answer(6, { wayOfAsking: "controlled", pageSet: "with the page" }),
        answer(7, { wayOfAsking: "controlled", pageSet: "without the page" }),
      ],
      brand,
    );
    expect(rates).toHaveLength(6);
  });
});
