import { parsedWith } from "../../utils/validation.js";
import { extractPage } from "../extractor/service.js";
import { auditQueryAlignment } from "../query-alignment/index.js";
import { pagesToTest } from "./pages.js";
import { questionsForPage } from "./questions.js";
import {
  QuestionBankOnPagesOptionsSchema,
  QuestionBankOptionsSchema,
  type QuestionBankOnPagesOptionsType,
  type QuestionBankOptionsType,
  type QuestionBankPageResultType,
  type QuestionBankPageType,
  type QuestionBankResultType,
  type QuestionCoverageType,
} from "./schema.js";

const QUESTIONS_SHOWN_AT_EACH_END = 2;

export async function testQuestionBankOnPages(
  options: QuestionBankOnPagesOptionsType,
): Promise<QuestionBankResultType> {
  const asked = parsedWith(QuestionBankOnPagesOptionsSchema, options);
  const pages = await pagesToTest(asked);
  if (pages.length === 0)
    throw new Error(
      "No pages to test. Name a folder of saved pages or a live page.",
    );
  return testQuestionBank({
    questions: asked.questions,
    pages,
    placeholderValues: asked.placeholderValues,
  });
}

export function testQuestionBank(
  options: QuestionBankOptionsType,
): QuestionBankResultType {
  const { questions, pages, placeholderValues } = parsedWith(
    QuestionBankOptionsSchema,
    options,
  );
  const testedPages = pages.map((page) =>
    testPage(page, questionsForPage(questions, page.url, placeholderValues)),
  );
  return {
    questionsInTheBank: questions.length,
    pagesTested: testedPages.length,
    pages: testedPages,
  };
}

function testPage(
  page: QuestionBankPageType,
  questions: string[],
): QuestionBankPageResultType {
  const extractedPage = extractPage(page.html, page.url);
  const alignment =
    questions.length > 0
      ? auditQueryAlignment(extractedPage, questions).rawData.queryAlignment
      : undefined;
  const coverages: QuestionCoverageType[] = (alignment?.queries ?? []).map(
    ({ query, structuralCoverage, bodyCoverage, missingTerms }) => ({
      question: query,
      structuralCoverage,
      bodyCoverage,
      missingTerms,
    }),
  );
  const bestCoveredFirst = [...coverages].sort(byCoverageBestFirst);
  const bestCoveredQuestions = bestCoveredFirst.slice(
    0,
    QUESTIONS_SHOWN_AT_EACH_END,
  );
  return {
    url: page.url,
    title: extractedPage.title,
    capturedAt: page.capturedAt,
    questionsTested: coverages.length,
    questionsWithNothingMissing: coverages.filter(hasNothingMissing).length,
    termsMissingMostOften: alignment?.termsMissingMostOften ?? [],
    bestCoveredQuestions,
    worstCoveredQuestions: bestCoveredFirst
      .slice(bestCoveredQuestions.length)
      .slice(-QUESTIONS_SHOWN_AT_EACH_END)
      .reverse(),
    questions: coverages,
  };
}

function byCoverageBestFirst(
  coverageA: QuestionCoverageType,
  coverageB: QuestionCoverageType,
): number {
  return (
    coverageB.bodyCoverage - coverageA.bodyCoverage ||
    coverageB.structuralCoverage - coverageA.structuralCoverage ||
    coverageA.question.localeCompare(coverageB.question)
  );
}

function hasNothingMissing(coverage: QuestionCoverageType): boolean {
  return coverage.missingTerms.length === 0;
}
