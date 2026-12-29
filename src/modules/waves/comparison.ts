import { brandRates } from "../answer-reports/rates.js";
import type { BrandRateType, BrandType } from "../answer-reports/schema.js";
import type {
  WaveChangeType,
  WaveComparisonType,
  WaveOfAnswersType,
} from "./schema.js";

export function compareWaves(
  earlier: WaveOfAnswersType,
  later: WaveOfAnswersType,
  brand: BrandType,
): WaveComparisonType {
  const paired = ratesPairedByHowTheyWereAsked(
    brandRates(earlier.answers, brand),
    brandRates(later.answers, brand),
  );
  return {
    earlierWave: earlier.name,
    laterWave: later.name,
    modelWarnings: [
      ...new Set(
        paired.changes
          .filter(wasAnsweredByDifferentModels)
          .map(
            (change) =>
              `${change.later.provider} answered as ${modelsThatAnswered(change.earlier)} in wave ${earlier.name} and as ${modelsThatAnswered(change.later)} in wave ${later.name}, so a change may come from the model.`,
          ),
      ),
    ],
    ...paired,
  };
}

function ratesPairedByHowTheyWereAsked(
  earlierRates: BrandRateType[],
  laterRates: BrandRateType[],
): Pick<
  WaveComparisonType,
  "changes" | "askedOnlyInTheEarlierWave" | "askedOnlyInTheLaterWave"
> {
  const changes: WaveChangeType[] = [];
  const askedOnlyInTheEarlierWave: BrandRateType[] = [];
  const askedOnlyInTheLaterWave: BrandRateType[] = [];
  const waysAsked = new Set(
    [...earlierRates, ...laterRates].map(howItWasAsked),
  );
  for (const wayAsked of waysAsked) {
    const earlier = earlierRates.filter(
      (rate) => howItWasAsked(rate) === wayAsked,
    );
    const later = laterRates.filter((rate) => howItWasAsked(rate) === wayAsked);
    const earlierWithNoModelMatch = earlier.filter(
      (rate) => !later.some((laterRate) => laterRate.model === rate.model),
    );
    const laterWithNoModelMatch = later.filter(
      (rate) =>
        !earlier.some((earlierRate) => earlierRate.model === rate.model),
    );
    const theModelWasSwapped =
      earlierWithNoModelMatch.length === 1 &&
      laterWithNoModelMatch.length === 1;
    for (const earlierRate of earlier) {
      const laterRate =
        later.find((rate) => rate.model === earlierRate.model) ??
        (theModelWasSwapped ? laterWithNoModelMatch[0] : undefined);
      if (laterRate) changes.push(changeBetween(earlierRate, laterRate));
    }
    if (theModelWasSwapped) continue;
    askedOnlyInTheEarlierWave.push(...earlierWithNoModelMatch);
    askedOnlyInTheLaterWave.push(...laterWithNoModelMatch);
  }
  return { changes, askedOnlyInTheEarlierWave, askedOnlyInTheLaterWave };
}

function howItWasAsked(rate: BrandRateType): string {
  return JSON.stringify([
    rate.question,
    rate.provider,
    rate.wayOfAsking,
    rate.pageSet,
    rate.webSearch,
    rate.collectedThrough,
  ]);
}

function changeBetween(
  earlier: BrandRateType,
  later: BrandRateType,
): WaveChangeType {
  return {
    earlier,
    later,
    namedRateChange: movementBetween(earlier.namedRate, later.namedRate),
    citedRateChange: movementBetween(earlier.citedRate, later.citedRate),
  };
}

function movementBetween(
  earlierRate: number | null,
  laterRate: number | null,
): number | null {
  return earlierRate === null || laterRate === null
    ? null
    : laterRate - earlierRate;
}

function wasAnsweredByDifferentModels(change: WaveChangeType): boolean {
  return (
    modelsThatAnswered(change.earlier) !== modelsThatAnswered(change.later)
  );
}

function modelsThatAnswered(rate: BrandRateType): string {
  return rate.modelsReported.length > 0
    ? [...rate.modelsReported].sort().join(" and ")
    : rate.model;
}
