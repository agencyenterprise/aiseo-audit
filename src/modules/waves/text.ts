import { wordsIn } from "../answer-collection/controlled.js";
import type {
  AnswerCollectionProgressType,
  PageSetType,
} from "../answer-collection/schema.js";
import { namesTheBrand } from "../answer-reports/brand.js";
import type { BrandRateType, BrandType } from "../answer-reports/schema.js";
import {
  answerReportAsText,
  countOutOf,
  howTheSeriesWasAsked,
  ratesAsText,
  settlingAsText,
} from "../answer-reports/text.js";
import type {
  RecordedAnswerType,
  WaveChangeType,
  WaveCollectionType,
  WaveComparisonType,
  WaveReportType,
} from "./schema.js";

export function waveCollectionAsText(
  collection: WaveCollectionType,
  brand: BrandType,
): string {
  return [
    `Wave ${collection.wave}: ${collection.answersCollectedInThisRun} answers collected, ${collection.answersAlreadyCollected} collected before, ${collection.answersThatFailed} failed.`,
    ratesAsText(collection.rates, brand),
    ...(collection.ratesAsRunsWereAdded
      ? [
          settlingAsText(collection.ratesAsRunsWereAdded),
          "Pass the smallest number of runs after which the rate stops moving as --repeat.",
        ]
      : []),
    collection.answersThatFailed > 0
      ? "Run the same command again to ask the failed ones again."
      : "",
    [
      `Answers are saved in ${collection.answersPath}`,
      ...(collection.searchesPath
        ? [
            `The searches the assistants ran are saved as a question file in ${collection.searchesPath}`,
          ]
        : []),
    ].join("\n"),
  ]
    .filter(Boolean)
    .join("\n\n");
}

export function answerCollectedAsText(
  {
    answersCollectedInThisRun,
    answersToCollectInThisRun,
    answer,
  }: AnswerCollectionProgressType,
  brand: BrandType,
): string {
  const outcome =
    answer.status === "failed"
      ? `failed: ${answer.error}`
      : namesTheBrand(answer, brand)
        ? `named ${brand.name}`
        : `did not name ${brand.name}`;
  const pageSet = answer.pageSet ? ` ${answer.pageSet}` : "";
  return `Answer ${answersCollectedInThisRun}/${answersToCollectInThisRun} ${answer.provider} ${answer.model} run ${answer.run}${pageSet}: ${outcome}`;
}

export function pageSetReadyAsText(pageSet: PageSetType): string {
  return `Controlled asking ${pageSet.name} hands each assistant ${pageSet.pages.length} pages, about ${wordsIn(pageSet).toLocaleString("en-US")} words, with every question.`;
}

export function recordedAnswerAsText({
  wave,
  answersPath,
  answer,
}: RecordedAnswerType): string {
  return [
    `Recorded as run ${answer.run} of "${answer.question}" for ${answer.provider} ${answer.model} in wave ${wave}.`,
    `It is labeled as collected through the app, and ${answer.citedUrls.length} links were found in it.`,
    `Answers are saved in ${answersPath}`,
  ].join("\n");
}

export function waveReportAsText(report: WaveReportType): string {
  if (!report.changes) return answerReportAsText(report);
  return [
    answerReportAsText(report),
    `## Changes since wave ${report.changes.earlierWave}`,
    waveChangesAsText(report.changes, report.brand) ||
      "No question was asked the same way in both waves.",
  ].join("\n\n");
}

export function waveChangesAsText(
  comparison: WaveComparisonType,
  brand: BrandType,
): string {
  return [
    ...comparison.modelWarnings.map((warning) => `⚠ ${warning}`),
    ...questionsIn(comparison.changes).map((question) =>
      [
        `"${question}"`,
        ...comparison.changes
          .filter((change) => change.later.question === question)
          .map((change) => changeAsText(change, brand)),
      ].join("\n"),
    ),
    askedInOneWaveOnly(
      comparison.askedOnlyInTheEarlierWave,
      comparison.earlierWave,
    ),
    askedInOneWaveOnly(
      comparison.askedOnlyInTheLaterWave,
      comparison.laterWave,
    ),
  ]
    .filter(Boolean)
    .join("\n\n");
}

function questionsIn(changes: WaveChangeType[]): string[] {
  return [...new Set(changes.map((change) => change.later.question))];
}

function changeAsText(change: WaveChangeType, brand: BrandType): string {
  const { earlier, later } = change;
  return [
    `  ${howTheSeriesWasAsked(later)}`,
    `  named ${brand.name} in ${countOutOf(earlier.runsThatNamedTheBrand, earlier.runsAnswered, "runs")}, then in ${countOutOf(later.runsThatNamedTheBrand, later.runsAnswered, "runs")}${movementOf(change.namedRateChange)}`,
    ...(brand.site
      ? [
          `  cited ${brand.site} in ${countOutOf(earlier.runsThatCitedTheBrand, earlier.runsAnswered, "runs")}, then in ${countOutOf(later.runsThatCitedTheBrand, later.runsAnswered, "runs")}${movementOf(change.citedRateChange)}`,
        ]
      : []),
  ].join("\n");
}

function movementOf(rateChange: number | null): string {
  if (rateChange === null) return ". One run is a reading, not a rate.";
  const points = Math.round(rateChange * 100);
  if (points === 0) return ": no change";
  return `: ${points > 0 ? "up" : "down"} ${Math.abs(points)} points`;
}

function askedInOneWaveOnly(rates: BrandRateType[], waveName: string): string {
  if (rates.length === 0) return "";
  return [
    `Asked only in wave ${waveName}:`,
    ...rates.map(
      (rate) => `- "${rate.question}" of ${rate.provider} ${rate.model}`,
    ),
  ].join("\n");
}
