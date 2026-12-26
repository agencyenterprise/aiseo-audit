# Programmatic API

`aiseo-audit` provides a typed Node.js API for page and sitemap analysis, report rendering, configuration, and result comparison, and for the 3.0 workflows: saving a site, testing a question bank, and asking AI assistants and reporting on their answers. It supports ESM and CommonJS and requires Node.js 22.23.4 or later.

## Install

```bash
npm install aiseo-audit
```

## Analyze and Render a Page

```typescript
import { analyzeUrl, loadConfig, renderReport } from "aiseo-audit";

const config = await loadConfig();
const result = await analyzeUrl({ url: "https://example.com" }, config);

console.log(result.overallScore);
console.log(result.grade);
console.log(result.stages?.technicalEligibility.status);

const html = renderReport(result, { format: "html" });
const markdown = renderReport(result, { format: "md" });
const json = renderReport(result, { format: "json" });
```

`AnalyzerOptionsType` accepts `url` plus optional `signalsBase`, `timeout`, and `userAgent` values. It also accepts `domainSignals` fetched earlier for the same site, which the analyzer reuses instead of reading the site's `robots.txt` and `llms.txt` again. Query, domain, engine, and scoring behavior belong to the configuration object.

## Configuration

`loadConfig()` searches upward from `process.cwd()` using the discovery order documented in the [CLI guide](CLI.md#configuration). Pass a path when your application starts elsewhere:

```typescript
const config = await loadConfig("/path/to/aiseo.config.json");
```

Use `loadConfigWithPath()` when the resolved config path is also needed, such as for tracked history.

## Analyze a Sitemap

```typescript
import { analyzeSitemap, loadConfig, renderSitemapReport } from "aiseo-audit";

const config = await loadConfig();
const result = await analyzeSitemap(
  { sitemapUrl: "https://example.com/sitemap.xml" },
  config,
);

const report = renderSitemapReport(result, { format: "html" });
```

Sitemap options also accept `signalsBase`, `timeout`, and `userAgent`. Processing is sequential by default and sitemap indexes are followed through five levels. Optional `maxUrls`, `concurrency`, `signal`, `evaluationDate`, and `onProgress` control larger runs.

## Save a Site and Test Questions

```typescript
import {
  captureSite,
  loadConfig,
  questionsIn,
  testQuestionBankOnPages,
} from "aiseo-audit";

const config = await loadConfig();
const run = await captureSite(
  { sitemapUrl: "https://example.com/sitemap.xml", folder: "./site" },
  config,
);
console.log(run.pagesSavedInThisRun, run.pagesLeftToSave);

const result = await testQuestionBankOnPages({
  questions: questionsIn("office cleaning companies\nprivate school cleaning"),
  savedPagesFolder: "./site",
  timeout: config.timeout,
  userAgent: config.userAgent,
});
console.log(result.pages[0].termsMissingMostOften);
```

`captureSite` is the `site` command. It skips pages that are already saved, so calling it again continues an unfinished run, and `listSitemapUrls` lists a sitemap's pages without auditing them. `testQuestionBankOnPages` is the `questions` command: it reads the saved pages in a folder, fetches any `liveUrls` you name, and tests every question on each page. `testQuestionBank` underneath takes pages you already hold as HTML, and it reads only that HTML, so it works on pages saved by any version of the tool.

## Ask the Assistants

```typescript
import {
  collectWave,
  recordCopiedAnswer,
  reportOnWave,
  waveReportAsText,
} from "aiseo-audit";

const collection = await collectWave({
  studyFolder: "./study",
  brand: { name: "Example", site: "example.com" },
  questions: ["Who cleans offices in Dallas?"],
  assistants: [{ provider: "openai", model: "<model>" }],
  repeats: 20,
  location: { city: "Dallas", region: "Texas", country: "US" },
});
console.log(collection.rates[0].namedRate, collection.rates[0].citedRate);

await recordCopiedAnswer({
  studyFolder: "./study",
  question: "Who cleans offices in Dallas?",
  provider: "chatgpt",
  model: "<model shown in the app>",
  text: "The answer copied from the app.",
});

const report = await reportOnWave({
  studyFolder: "./study",
  pagesFolder: "./site",
});
console.log(waveReportAsText(report));
```

Each command is one workflow function, and the command line adds only flags and printing. `collectWave` is the `ask` command: it saves the wave's record, every answer and the searches, and it continues a wave that was started before. Pass `controlled` with a folder of saved pages and the page under test to ask by controlled asking, `askLive: false` to leave live asking out, and `settle: true` to ask the first question 100 times and get the rate as runs were added. `recordCopiedAnswer` is the `record` command, and `reportOnWave` is the `compare` command: it reports the latest wave, takes the brand from that wave's record, and sets the wave before it beside it when there is one.

`collectWave` reads API keys from the environment through `collectAnswers`, which is the only part of the package that does. `addConnection` registers a connection to any other assistant: an object with a `provider` name, `canSearchTheWeb`, and an `ask` function that returns the answer with its searches, sources and cited links.

The functions underneath are exported as well. `collectAnswers` asks without saving, and every other one takes answers you pass in and makes no call. `reportOnAnswers` builds the report, and `compareWaves` sets two lists of answers side by side. `namesInTheAnswers`, `sitesTheAnswersCited`, `searchesTheAssistantsRan`, `wordsAddedToTheSearches`, `pageCoverageBesideAnswerRates`, `citedPagesCheckedForTheBrand` and `ratesAsRunsWereAdded` return the data behind each part of the report.

Every shape that is saved to disk or read from a file has a zod schema in its module's `schema.ts`. `AnswerSchema`, `AssistantSchema` and `ReportListsSchema` are exported, so your own code can validate a saved answer, an assistants file or a lists file the same way the commands do.

## Compare Results

`computeDiff(current, baseline)` compares two analyzer results and returns the overall, category, stage, and per-query deltas that are available.

```typescript
import { computeDiff, loadBaselineResult, renderDiffReport } from "aiseo-audit";

const baseline = await loadBaselineResult("./previous-audit.json");
const diff = computeDiff(result, baseline);
const markdown = renderDiffReport(result, diff, { format: "md" });
```

For the complete tracked-history workflow, use `orchestrateDiff()`. `renderHistoryTimeline(diffMap, { format })` renders the URL history map maintained in config.

## Recompute Pipeline Stages

`computeStages(categories, rawData, { queries, domain })` recomputes the four pipeline stages. `makeDiagnostic()` creates an unscored diagnostic factor for extensions that need to preserve observations outside score denominators.

## Runtime Exports

```typescript
import {
  analyzeUrl,
  analyzeSitemap,
  computeDiff,
  computeStages,
  loadBaselineResult,
  loadConfig,
  loadConfigWithPath,
  makeDiagnostic,
  orchestrateDiff,
  renderDiffReport,
  renderHistoryTimeline,
  renderReport,
  renderSitemapReport,
  FetchError,
  analyzeHtml,
  captureUrl,
  analyzeSnapshot,
  listSitemapUrls,
  captureSite,
  readSavedPages,
  placeholderValuesIn,
  questionsIn,
  renderQuestionBankReport,
  testQuestionBank,
  collectAnswers,
  answerCopiedFromAnApp,
  addConnection,
  AnswerSchema,
  AssistantSchema,
  listWaves,
  listWavesToCompare,
  readAnswersInWave,
  readWaveSettings,
  saveAnswerInWave,
  saveWaveSettings,
  compareWaves,
  reportOnAnswers,
  answerReportAsText,
  brandRates,
  ratesAsRunsWereAdded,
  namesInTheAnswers,
  sitesTheAnswersCited,
  searchesAsAQuestionFile,
  searchesTheAssistantsRan,
  wordsAddedToTheSearches,
  addressesTheAnswersCited,
  citedPagesCheckedForTheBrand,
  pageCoverageBesideAnswerRates,
  ReportListsSchema,
  FindingSchema,
  pageUrlsListedIn,
  testQuestionBankOnPages,
  collectWave,
  recordCopiedAnswer,
  addressesCitedInWave,
  reportOnWave,
  waveCollectionAsText,
  waveReportAsText,
} from "aiseo-audit";
```

## Exported Types

```typescript
import type {
  AiseoConfigInputType,
  AiseoConfigType,
  AnalyzerOptionsType,
  AnalyzerResultType,
  AnswerCollectionOptionsType,
  AnswerCollectionResultType,
  AnswerReportOptionsType,
  AnswerReportType,
  AnswerType,
  AskRequestType,
  AssistantConnectionType,
  AssistantReplyType,
  AssistantType,
  AuditResultType,
  AuditSnapshotType,
  BrandRateType,
  BrandType,
  BuyerLocationType,
  CategoryDeltaType,
  CategoryNameType,
  CategoryResultType,
  CategoryWeightType,
  CitedPagesType,
  CitedSitesType,
  ControlledAskingType,
  CopiedAnswerToRecordType,
  DiffEntryType,
  DiffResultType,
  DomainOptionType,
  DomainSignalsType,
  EngineProfileType,
  EvidenceTierType,
  ExternalLinkType,
  ExtractedPageType,
  FactorResultType,
  FetchErrorCode,
  FetchResultType,
  FindingLocationType,
  FindingType,
  GateResultType,
  GradeType,
  HtmlAnalyzerOptionsType,
  NamesInTheAnswersType,
  OrchestrateDiffInputs,
  OrchestrateDiffOutcome,
  PageBesideAnswersType,
  PageGivenType,
  PageNotSavedType,
  PageSetType,
  PageStatsType,
  PlaceholderValuesType,
  QuestionBankOnPagesOptionsType,
  QuestionBankOptionsType,
  QuestionBankPageResultType,
  QuestionBankPageType,
  QuestionBankResultType,
  QuestionCoverageType,
  RecommendationType,
  RecordedAnswerType,
  RenderOptionsType,
  ReportFormatType,
  ReportListsType,
  SavedPageType,
  ScoreSummaryType,
  SettlingType,
  SiteCaptureOptionsType,
  SiteCaptureProgressType,
  SiteCaptureResultType,
  SitemapOptionsType,
  SitemapResultType,
  SitemapUrlResultType,
  SiteTypesType,
  SnapshotReplayOptionsType,
  StageNameType,
  StageScoresType,
  StageScoreType,
  StageWeightType,
  WaveChangeType,
  WaveCollectionOptionsType,
  WaveCollectionType,
  WaveComparisonType,
  WaveReportOptionsType,
  WaveReportType,
  WaveSettingsType,
  WayOfAskingType,
} from "aiseo-audit";
```

Both lists mirror the public exports in `src/index.ts`.

## Recommendation Shape

```typescript
type RecommendationType = {
  category: string;
  factor: string;
  currentValue: string;
  priority: "high" | "medium" | "low";
  recommendation: string;
  auditPoints?: number;
  evidence?: EvidenceTierType;
  citations?: string[];
  direction?: "simplify" | "deepen" | "shorten" | "expand" | "add" | "remove";
  steps?: string[];
  codeExample?: string;
  learnMoreUrl?: string;
};
```

`auditPoints` is the factor's internal audit weight, not a predicted or additive change in citation probability.

## Error Handling

Network failures from the HTTP layer can be identified with `FetchError` and its `FetchErrorCode`. A page the site refuses to serve raises a `FetchError` with the code `REFUSED_BY_SITE`, and no result is produced. Schema validation and configuration errors are regular errors. Applications should also account for response variability: deterministic scoring assumes identical fetched HTML, tool version, and configuration.

The analyzer parses fetched HTML and does not execute client-side JavaScript or inspect a rendered browser layout. See the [README limitations](../README.md#limitations) before integrating it into a quality gate.

## Offline analysis, snapshots, and findings

See [Reliable audits and integrations](RELIABILITY.md) for `analyzeHtml`, `captureUrl`,
`analyzeSnapshot`, versioned findings, comparison metadata, and cancellation.

3.0 adds two things to snapshots. `analyzeSnapshot(snapshot, { queries })` tests a saved snapshot
against new target queries, and a snapshot holds the text the audit scored as `readableText`.
