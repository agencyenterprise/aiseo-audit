import type {
  AddedWordType,
  AnswerReportType,
  BrandRateType,
  BrandType,
  CitedPagesType,
  CitedSitesType,
  CollectedThroughType,
  NamesInTheAnswersType,
  PageBesideAnswersType,
  PageCoverageType,
  SearchCountType,
  SettlingType,
} from "./schema.js";
import { shareOrNothingForASingleAnswer } from "./tally.js";

const WHERE_THE_ANSWERS_CAME_FROM: Record<CollectedThroughType, string> = {
  api: "",
  app: ", in answers copied from an app",
};

export function answerReportAsText(report: AnswerReportType): string {
  const { brand } = report;
  return [
    `# Answers about ${brand.name} in wave ${report.wave}`,
    `${report.answersAnswered} answers were collected and ${report.answersThatFailed} calls failed.`,
    `## How often ${brand.name} was named and cited`,
    ratesAsText(report.rates, brand),
    ...report.liveAnswersByHowTheyWereCollected.flatMap(
      ({ collectedThrough, names, citedSites }) => [
        `## ${brand.name} beside the other names${WHERE_THE_ANSWERS_CAME_FROM[collectedThrough]}`,
        namesAsText(names),
        `## Sites the answers cited${WHERE_THE_ANSWERS_CAME_FROM[collectedThrough]}`,
        citedSitesAsText(citedSites),
      ],
    ),
    "## Searches the assistants ran",
    searchesAsText(report.searches, report.wordsAddedToSearches),
    ...(report.pagesBesideAnswers
      ? [
          "## The page beside the answers",
          pagesBesideAnswersAsText(report.pagesBesideAnswers, brand),
        ]
      : []),
    ...(report.citedPages
      ? [
          "## Pages the answers cited",
          citedPagesAsText(report.citedPages, brand),
        ]
      : []),
  ].join("\n\n");
}

export function ratesAsText(rates: BrandRateType[], brand: BrandType): string {
  return questionsIn(rates)
    .map((question) =>
      [
        `"${question}"`,
        ...rates
          .filter((rate) => rate.question === question)
          .map((rate) => rateAsText(rate, brand)),
      ].join("\n"),
    )
    .join("\n\n");
}

export function settlingAsText(settling: SettlingType[]): string {
  return settling
    .map(({ question, provider, model, readings }) =>
      [
        `Rate as runs were added, for "${question}" asked of ${provider} ${model}:`,
        ...readings.map(
          ({ runs, namedRate, citedRate }) =>
            `  after ${runs} runs: named in ${asPercent(namedRate)}, cited in ${asPercent(citedRate)}`,
        ),
      ].join("\n"),
    )
    .join("\n\n");
}

export function howTheSeriesWasAsked(rate: BrandRateType): string {
  const reported =
    rate.modelsReported.length > 0
      ? `, reported as ${rate.modelsReported.join(" and ")}`
      : "";
  return [
    `${rate.provider} ${rate.model}${reported}`,
    rate.pageSet
      ? `${rate.wayOfAsking} asking ${rate.pageSet}`
      : `${rate.wayOfAsking} asking`,
    webSearchAsText(rate.webSearch),
    `collected through the ${rate.collectedThrough === "api" ? "API" : "app"}`,
  ].join(", ");
}

export function countsAsText(rate: BrandRateType, brand: BrandType): string {
  return [
    `named ${brand.name} in ${countOutOf(rate.runsThatNamedTheBrand, rate.runsAnswered, "runs")}`,
    ...(brand.site
      ? [
          `cited ${brand.site} in ${countOutOf(rate.runsThatCitedTheBrand, rate.runsAnswered, "runs")}`,
        ]
      : []),
  ].join(", ");
}

export function countOutOf(
  count: number,
  total: number,
  whatIsCounted: string,
): string {
  const share = shareOrNothingForASingleAnswer(count, total);
  const asAShare = share === null ? "" : ` (${asPercent(share)})`;
  return `${count} of ${total} ${whatIsCounted}${asAShare}`;
}

export function asPercent(share: number): string {
  return `${Math.round(share * 100)}%`;
}

function questionsIn(rates: BrandRateType[]): string[] {
  return [...new Set(rates.map((rate) => rate.question))];
}

function rateAsText(rate: BrandRateType, brand: BrandType): string {
  return `  ${howTheSeriesWasAsked(rate)}\n  ${whatTheRunsShowed(rate, brand)}`;
}

function whatTheRunsShowed(rate: BrandRateType, brand: BrandType): string {
  if (rate.runsAnswered === 0)
    return `No run was answered, and ${counted(rate.runsThatFailed, "call")} failed.`;
  const oneRunIsNotARate =
    rate.namedRate === null ? " One run is a reading, not a rate." : "";
  return `${countsAsText(rate, brand)}.${oneRunIsNotARate}`;
}

function webSearchAsText(webSearch: boolean | null): string {
  if (webSearch === null) return "web search not recorded";
  return webSearch ? "web search on" : "web search off";
}

const ROWS_SHOWN_IN_A_LIST = 20;

export function namesAsText(counted: NamesInTheAnswersType): string {
  return [
    `Counted over ${counted.answersCounted} answers.`,
    ...counted.names.map(
      (name) =>
        `- ${name.name}${name.isTheBrand ? ", the brand" : ""}: named in ${countOutOf(name.answersThatNamedIt, counted.answersCounted, "answers")}`,
    ),
    ...(counted.names.length === 1
      ? ["No other names were given to look for."]
      : []),
  ].join("\n");
}

export function citedSitesAsText(cited: CitedSitesType): string {
  if (cited.sites.length === 0) return "No answer cited a site.";
  return [
    `Counted over ${cited.answersCounted} answers.`,
    "By type:",
    ...cited.types.map(
      (type) =>
        `- ${type.type}: ${counted(type.sites, "site")}, cited in ${countOutOf(type.answersThatCitedIt, cited.answersCounted, "answers")}`,
    ),
    "Sites cited most often:",
    ...firstRowsOf(
      cited.sites.map(
        (site) =>
          `- ${site.site} (${site.type}): cited in ${countOutOf(site.answersThatCitedIt, cited.answersCounted, "answers")}`,
      ),
      "sites",
    ),
  ].join("\n");
}

export function searchesAsText(
  searches: SearchCountType[],
  wordsAdded: AddedWordType[],
): string {
  if (searches.length === 0) return "No searches were recorded.";
  const searchesRun = searches.reduce(
    (total, search) => total + search.timesRun,
    0,
  );
  return [
    `Searches recorded: ${searchesRun}, of which ${searches.length} are different.`,
    "Words the assistants added most often that the questions did not have:",
    ...firstRowsOf(
      wordsAdded.map(
        ({ word, searches }) =>
          `- ${word}: in ${counted(searches, "search", "searches")}`,
      ),
      "words",
    ),
    "Searches run most often:",
    ...firstRowsOf(
      searches.map(
        ({ search, timesRun }) => `- "${search}": ${counted(timesRun, "time")}`,
      ),
      "searches",
    ),
  ].join("\n");
}

export function pagesBesideAnswersAsText(
  rows: PageBesideAnswersType[],
  brand: BrandType,
): string {
  return rows
    .map(({ question, bestCoveringPage, rates }) =>
      [
        `"${question}"`,
        `  ${pageCoverageAsText(bestCoveringPage)}`,
        ...rates.map(
          (rate) =>
            `  ${howTheSeriesWasAsked(rate)}: ${countsAsText(rate, brand)}.`,
        ),
      ].join("\n"),
    )
    .join("\n\n");
}

export function citedPagesAsText(
  cited: CitedPagesType,
  brand: BrandType,
): string {
  return [
    `Pages cited: ${cited.pagesCited}. Pages saved: ${cited.pagesSaved}. Of the saved pages, ${cited.pagesOnOtherSites} are on other sites, and ${brand.name} is mentioned on ${cited.pagesOnOtherSitesThatMentionTheBrand} of them.`,
    ...(cited.pagesOnOtherSites > 0
      ? ["Pages on other sites cited most often:"]
      : []),
    ...firstRowsOf(
      cited.pagesOnOtherSitesMostCitedFirst.map(
        (page) =>
          `- ${page.url} (cited in ${counted(page.answersThatCitedIt, "answer")}, scored ${page.score}/100): ${page.mentionsTheBrand ? "mentions" : "does not mention"} ${brand.name}`,
      ),
      "pages",
    ),
  ].join("\n");
}

function pageCoverageAsText(page: PageCoverageType | null): string {
  if (!page) return "No page was tested for this question.";
  const missing =
    page.missingTerms.length > 0
      ? ` Missing: ${page.missingTerms.join(", ")}.`
      : " Nothing is missing.";
  return `Page ${page.url} covers ${asPercent(page.bodyCoverage)} of the question's words.${missing}`;
}

export function counted(
  count: number,
  singular: string,
  plural = `${singular}s`,
): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

function firstRowsOf(rows: string[], whatTheRowsAre: string): string[] {
  return rows.length > ROWS_SHOWN_IN_A_LIST
    ? [
        ...rows.slice(0, ROWS_SHOWN_IN_A_LIST),
        `- and ${rows.length - ROWS_SHOWN_IN_A_LIST} more ${whatTheRowsAre}`,
      ]
    : rows;
}
