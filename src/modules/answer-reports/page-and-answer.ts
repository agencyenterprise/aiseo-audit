import type { AnswerType } from "../answer-collection/schema.js";
import type {
  QuestionBankPageResultType,
  QuestionBankPageType,
} from "../question-bank/schema.js";
import { testQuestionBank } from "../question-bank/service.js";
import { brandRates } from "./rates.js";
import type {
  BrandType,
  PageBesideAnswersType,
  PageCoverageType,
} from "./schema.js";

export function pageCoverageBesideAnswerRates(
  answers: AnswerType[],
  pages: QuestionBankPageType[],
  brand: BrandType,
): PageBesideAnswersType[] {
  const liveAnswers = answers.filter((answer) => answer.wayOfAsking === "live");
  const questions = [...new Set(liveAnswers.map((answer) => answer.question))];
  const testedPages = testQuestionBank({ questions, pages }).pages;
  const rates = brandRates(liveAnswers, brand);
  return questions.map((question) => ({
    question,
    bestCoveringPage: pageThatCoversBest(question, testedPages),
    rates: rates.filter((rate) => rate.question === question),
  }));
}

function pageThatCoversBest(
  question: string,
  testedPages: QuestionBankPageResultType[],
): PageCoverageType | null {
  const [best] = testedPages
    .flatMap((page) =>
      page.questions
        .filter((coverage) => coverage.question === question)
        .map((coverage) => ({ page, coverage })),
    )
    .sort(
      (testedA, testedB) =>
        testedB.coverage.bodyCoverage - testedA.coverage.bodyCoverage ||
        testedB.coverage.structuralCoverage -
          testedA.coverage.structuralCoverage ||
        testedA.page.url.localeCompare(testedB.page.url),
    );
  return best
    ? {
        url: best.page.url,
        title: best.page.title,
        bodyCoverage: best.coverage.bodyCoverage,
        missingTerms: best.coverage.missingTerms,
      }
    : null;
}
