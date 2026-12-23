import { parsedWith } from "../../utils/validation.js";
import { CollectedThroughSchema } from "../answer-collection/schema.js";
import { citedPagesCheckedForTheBrand } from "./cited-pages.js";
import { sitesTheAnswersCited } from "./cited-sites.js";
import { namesInTheAnswers } from "./names.js";
import { pageCoverageBesideAnswerRates } from "./page-and-answer.js";
import { brandRates } from "./rates.js";
import {
  AnswerReportOptionsSchema,
  type AnswerReportOptionsType,
  type AnswerReportType,
} from "./schema.js";
import {
  searchesTheAssistantsRan,
  wordsAddedToTheSearches,
} from "./searches.js";
import { answeredAmong } from "./tally.js";

export function reportOnAnswers(
  options: AnswerReportOptionsType,
): AnswerReportType {
  const { wave, answers, brand, lists, pagesOfTheBrand, citedPages } =
    parsedWith(AnswerReportOptionsSchema, options);
  const liveAnswers = answers.filter((answer) => answer.wayOfAsking === "live");
  return {
    wave,
    brand,
    answersAnswered: answeredAmong(answers).length,
    answersThatFailed: answers.length - answeredAmong(answers).length,
    rates: brandRates(answers, brand),
    liveAnswersByHowTheyWereCollected: CollectedThroughSchema.options
      .map((collectedThrough) => ({
        collectedThrough,
        answers: liveAnswers.filter(
          (answer) => answer.collectedThrough === collectedThrough,
        ),
      }))
      .filter((collected) => collected.answers.length > 0)
      .map((collected) => ({
        collectedThrough: collected.collectedThrough,
        names: namesInTheAnswers(collected.answers, brand, lists.otherNames),
        citedSites: sitesTheAnswersCited(
          collected.answers,
          brand,
          lists.siteTypes,
        ),
      })),
    searches: searchesTheAssistantsRan(answers),
    wordsAddedToSearches: wordsAddedToTheSearches(answers),
    ...(pagesOfTheBrand && {
      pagesBesideAnswers: pageCoverageBesideAnswerRates(
        answers,
        pagesOfTheBrand,
        brand,
      ),
    }),
    ...(citedPages && {
      citedPages: citedPagesCheckedForTheBrand(liveAnswers, citedPages, brand),
    }),
  };
}
