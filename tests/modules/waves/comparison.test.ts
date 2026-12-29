import { describe, expect, it } from "vitest";
import { waveChangesAsText } from "../../../src/modules/waves/text.js";
import { compareWaves } from "../../../src/modules/waves/comparison.js";
import { answerWith } from "../../helpers/answers.js";

const brand = { name: "Acme", site: "acme.example" };
const namesAcme = { answer: "Acme is a strong choice." };
const citesAcme = { citedUrls: ["https://acme.example/dallas"] };

describe("one wave beside another", () => {
  it("shows how the rates moved for each question asked the same way", () => {
    const comparison = compareWaves(
      {
        name: "2026-12-02",
        answers: [
          answerWith({ run: 1, ...namesAcme }),
          answerWith({ run: 2 }),
          answerWith({ run: 3 }),
          answerWith({ run: 4 }),
        ],
      },
      {
        name: "2026-12-16",
        answers: [
          answerWith({ run: 1, ...namesAcme, ...citesAcme }),
          answerWith({ run: 2, ...namesAcme }),
          answerWith({ run: 3, ...namesAcme }),
          answerWith({ run: 4 }),
        ],
      },
      brand,
    );
    expect(comparison.modelWarnings).toEqual([]);
    expect(comparison.changes).toHaveLength(1);
    expect(comparison.changes[0]).toMatchObject({
      earlier: { runsThatNamedTheBrand: 1, namedRate: 0.25 },
      later: { runsThatNamedTheBrand: 3, namedRate: 0.75 },
      namedRateChange: 0.5,
      citedRateChange: 0.25,
    });
    expect(waveChangesAsText(comparison, brand)).toBe(
      [
        '"Who cleans offices in Dallas?"',
        "  practice model, reported as model-v1, live asking, web search on, collected through the API",
        "  named Acme in 1 of 4 runs (25%), then in 3 of 4 runs (75%): up 50 points",
        "  cited acme.example in 0 of 4 runs (0%), then in 1 of 4 runs (25%): up 25 points",
      ].join("\n"),
    );
  });

  it("warns when the provider reported a different model", () => {
    const comparison = compareWaves(
      {
        name: "2026-12-02",
        answers: [answerWith({ run: 1 }), answerWith({ run: 2 })],
      },
      {
        name: "2026-12-16",
        answers: [
          answerWith({ run: 1, modelReported: "model-v2" }),
          answerWith({ run: 2, modelReported: "model-v2" }),
        ],
      },
      brand,
    );
    expect(comparison.modelWarnings).toEqual([
      "practice answered as model-v1 in wave 2026-12-02 and as model-v2 in wave 2026-12-16, so a change may come from the model.",
    ]);
    expect(waveChangesAsText(comparison, brand)).toContain(
      "⚠ practice answered as model-v1",
    );
    expect(waveChangesAsText(comparison, brand)).toContain(": no change");
  });

  it("pairs a provider's one model with its one newer model, and warns", () => {
    const comparison = compareWaves(
      {
        name: "2026-12-02",
        answers: [
          answerWith({ model: "old-model", modelReported: null, ...namesAcme }),
          answerWith({ model: "old-model", modelReported: null, run: 2 }),
        ],
      },
      {
        name: "2026-12-16",
        answers: [
          answerWith({ model: "new-model", modelReported: null }),
          answerWith({ model: "new-model", modelReported: null, run: 2 }),
        ],
      },
      brand,
    );
    expect(comparison.changes).toHaveLength(1);
    expect(comparison.changes[0].namedRateChange).toBe(-0.5);
    expect(comparison.modelWarnings).toEqual([
      "practice answered as old-model in wave 2026-12-02 and as new-model in wave 2026-12-16, so a change may come from the model.",
    ]);
    expect(waveChangesAsText(comparison, brand)).toContain(": down 50 points");
  });

  it("keeps the same model paired when a provider answered with two", () => {
    const comparison = compareWaves(
      {
        name: "2026-12-02",
        answers: [
          answerWith({ model: "model-a" }),
          answerWith({ model: "model-b" }),
        ],
      },
      {
        name: "2026-12-16",
        answers: [
          answerWith({ model: "model-b" }),
          answerWith({ model: "model-c" }),
        ],
      },
      brand,
    );
    expect(
      comparison.changes.map((change) => [
        change.earlier.model,
        change.later.model,
      ]),
    ).toEqual([
      ["model-a", "model-c"],
      ["model-b", "model-b"],
    ]);
  });

  it("lists what was asked in one wave only, and never shows one run as a rate", () => {
    const comparison = compareWaves(
      {
        name: "2026-12-02",
        answers: [
          answerWith({}),
          answerWith({ question: "Who cleans schools?" }),
        ],
      },
      {
        name: "2026-12-16",
        answers: [
          answerWith({ ...namesAcme }),
          answerWith({ question: "Who cleans clinics?" }),
          answerWith({ collectedThrough: "app", webSearch: null }),
        ],
      },
      brand,
    );
    expect(comparison.changes).toHaveLength(1);
    expect(comparison.changes[0].namedRateChange).toBeNull();
    const text = waveChangesAsText(comparison, brand);
    expect(text).toContain(
      "named Acme in 0 of 1 runs, then in 1 of 1 runs. One run is a reading, not a rate.",
    );
    expect(text).toContain(
      'Asked only in wave 2026-12-02:\n- "Who cleans schools?" of practice model',
    );
    expect(text).toContain(
      'Asked only in wave 2026-12-16:\n- "Who cleans clinics?" of practice model\n- "Who cleans offices in Dallas?" of practice model',
    );
  });
});
