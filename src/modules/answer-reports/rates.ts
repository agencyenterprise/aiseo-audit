import type { AnswerType } from "../answer-collection/schema.js";
import { citesTheBrand, namesTheBrand } from "./brand.js";
import type { BrandRateType, BrandType } from "./schema.js";
import { answeredAmong, shareOrNothingForASingleAnswer } from "./tally.js";

export function brandRates(
  answers: AnswerType[],
  brand: BrandType,
): BrandRateType[] {
  return answersBySeries(answers).map((series) => rateOf(series, brand));
}

export function answersBySeries(answers: AnswerType[]): AnswerType[][] {
  const series = new Map<string, AnswerType[]>();
  for (const answer of answers) {
    const howItWasAsked = JSON.stringify([
      answer.question,
      answer.provider,
      answer.model,
      answer.wayOfAsking,
      answer.pageSet,
      answer.webSearch,
      answer.collectedThrough,
    ]);
    series.set(howItWasAsked, [...(series.get(howItWasAsked) ?? []), answer]);
  }
  return [...series.values()];
}

function rateOf(series: AnswerType[], brand: BrandType): BrandRateType {
  const [first] = series;
  const answered = answeredAmong(series);
  const runsThatNamedTheBrand = answered.filter((answer) =>
    namesTheBrand(answer, brand),
  ).length;
  const runsThatCitedTheBrand = answered.filter((answer) =>
    citesTheBrand(answer, brand),
  ).length;
  return {
    question: first.question,
    provider: first.provider,
    model: first.model,
    modelsReported: [
      ...new Set(
        answered.flatMap((answer) =>
          answer.modelReported ? [answer.modelReported] : [],
        ),
      ),
    ],
    wayOfAsking: first.wayOfAsking,
    pageSet: first.pageSet,
    webSearch: first.webSearch,
    collectedThrough: first.collectedThrough,
    runsAnswered: answered.length,
    runsThatFailed: series.length - answered.length,
    runsThatNamedTheBrand,
    runsThatCitedTheBrand,
    namedRate: shareOrNothingForASingleAnswer(
      runsThatNamedTheBrand,
      answered.length,
    ),
    citedRate: shareOrNothingForASingleAnswer(
      runsThatCitedTheBrand,
      answered.length,
    ),
  };
}
