import type {
  QuestionBankPageResultType,
  QuestionBankReportFormatType,
  QuestionBankResultType,
  QuestionCoverageType,
} from "./schema.js";

const MISSING_TERMS_SHOWN = 10;

export function renderQuestionBankReport(
  result: QuestionBankResultType,
  format: QuestionBankReportFormatType,
): string {
  if (format === "json") return JSON.stringify(result, null, 2);
  const heading = `Question bank: ${result.questionsInTheBank} questions, ${result.pagesTested} pages`;
  return format === "md"
    ? [`# ${heading}`, ...result.pages.map(pageAsMarkdown)].join("\n\n")
    : [heading, ...result.pages.map(pageAsText)].join("\n\n");
}

function pageAsText(page: QuestionBankPageResultType): string {
  return [
    `${page.url}  "${page.title}"`,
    ...whatWasFoundOn(page).map((line) => `  ${line}`),
  ].join("\n");
}

function pageAsMarkdown(page: QuestionBankPageResultType): string {
  return [
    `## ${page.title || page.url}`,
    "",
    page.url,
    "",
    ...whatWasFoundOn(page).map((line) => `- ${line}`),
  ].join("\n");
}

function whatWasFoundOn(page: QuestionBankPageResultType): string[] {
  return [
    coveredLine(page),
    `Missing most often: ${missingMostOften(page)}`,
    ...page.bestCoveredQuestions.map(
      (coverage) => `Best covered: ${questionWithCoverage(coverage)}`,
    ),
    ...page.worstCoveredQuestions.map(
      (coverage) => `Worst covered: ${questionWithCoverage(coverage)}`,
    ),
  ];
}

function coveredLine(page: QuestionBankPageResultType): string {
  return `The page has every term for ${page.questionsWithNothingMissing} of ${page.questionsTested} questions`;
}

function missingMostOften(page: QuestionBankPageResultType): string {
  const terms = page.termsMissingMostOften
    .slice(0, MISSING_TERMS_SHOWN)
    .map(({ term, queryCount }) => `${term} (${queryCount})`);
  return terms.length > 0 ? terms.join(", ") : "nothing";
}

function questionWithCoverage(coverage: QuestionCoverageType): string {
  const missing =
    coverage.missingTerms.length > 0
      ? `, missing ${coverage.missingTerms.join(", ")}`
      : "";
  return `"${coverage.question}" ${Math.round(coverage.bodyCoverage * 100)}%${missing}`;
}
