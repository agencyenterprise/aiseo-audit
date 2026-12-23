import { describe, expect, it } from "vitest";
import { StageScoresSchema } from "../../../src/modules/scoring/schema.js";
import { makeStages } from "../../helpers/results.js";

function stagesSavedWithStatus(status: string) {
  const stages = makeStages();
  return {
    ...stages,
    technicalEligibility: { ...stages.technicalEligibility, status },
  };
}

describe("the eligibility status in saved results", () => {
  it.each([
    ["pass", "readable"],
    ["fail", "blocked"],
  ])(
    'reads "%s", saved before the rename, as "%s"',
    (statusBeforeTheRename, statusToday) => {
      const stages = StageScoresSchema.parse(
        stagesSavedWithStatus(statusBeforeTheRename),
      );
      expect(stages.technicalEligibility.status).toBe(statusToday);
    },
  );

  it.each(["readable", "blocked"])('keeps "%s" as it is', (status) => {
    const stages = StageScoresSchema.parse(stagesSavedWithStatus(status));
    expect(stages.technicalEligibility.status).toBe(status);
  });

  it("rejects a status it does not know", () => {
    expect(
      StageScoresSchema.safeParse(stagesSavedWithStatus("maybe")).success,
    ).toBe(false);
  });
});
