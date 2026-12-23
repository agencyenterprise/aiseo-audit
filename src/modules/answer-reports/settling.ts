import type { AnswerType } from "../answer-collection/schema.js";
import { citesTheBrand, namesTheBrand } from "./brand.js";
import { answersBySeries } from "./rates.js";
import type { BrandType, RateReadingType, SettlingType } from "./schema.js";
import { answeredAmong } from "./tally.js";

const RUNS_BETWEEN_READINGS = 10;

export function ratesAsRunsWereAdded(
  answers: AnswerType[],
  brand: BrandType,
): SettlingType[] {
  return answersBySeries(answers).map((series) => {
    const answeredInRunOrder = answeredAmong(series).sort(
      (answerA, answerB) => answerA.run - answerB.run,
    );
    return {
      question: series[0].question,
      provider: series[0].provider,
      model: series[0].model,
      readings: runCountsToReadAt(answeredInRunOrder.length).map((runs) =>
        readingAfter(runs, answeredInRunOrder, brand),
      ),
    };
  });
}

function runCountsToReadAt(runsAnswered: number): number[] {
  const runCounts: number[] = [];
  for (
    let runs = RUNS_BETWEEN_READINGS;
    runs < runsAnswered;
    runs += RUNS_BETWEEN_READINGS
  )
    runCounts.push(runs);
  return runsAnswered > 0 ? [...runCounts, runsAnswered] : runCounts;
}

function readingAfter(
  runs: number,
  answeredInRunOrder: AnswerType[],
  brand: BrandType,
): RateReadingType {
  const firstRuns = answeredInRunOrder.slice(0, runs);
  return {
    runs,
    namedRate:
      firstRuns.filter((answer) => namesTheBrand(answer, brand)).length / runs,
    citedRate:
      firstRuns.filter((answer) => citesTheBrand(answer, brand)).length / runs,
  };
}
