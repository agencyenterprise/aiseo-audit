export {
  analyzeUrl,
  analyzeHtml,
  captureUrl,
  analyzeSnapshot,
} from "./modules/analyzer/service.js";
export { loadConfig, loadConfigWithPath } from "./modules/config/service.js";
export { loadBaselineResult } from "./modules/diff/history.js";
export { orchestrateDiff } from "./modules/diff/orchestrate.js";
export type {
  OrchestrateDiffInputs,
  OrchestrateDiffOutcome,
} from "./modules/diff/orchestrate.js";
export { computeDiff } from "./modules/diff/service.js";
export {
  renderDiffReport,
  renderHistoryTimeline,
  renderReport,
  renderSitemapReport,
} from "./modules/report/service.js";
export { makeDiagnostic } from "./modules/scoring/service.js";
export { computeStages } from "./modules/scoring/stages.js";
export { analyzeSitemap, listSitemapUrls } from "./modules/sitemap/service.js";
export {
  captureSite,
  pageUrlsListedIn,
} from "./modules/site-capture/service.js";
export { readSavedPages } from "./modules/site-capture/saved-pages.js";
export type {
  PageNotSavedType,
  SavedPageType,
  SiteCaptureOptionsType,
  SiteCaptureProgressType,
  SiteCaptureResultType,
} from "./modules/site-capture/schema.js";
export {
  placeholderValuesIn,
  questionsIn,
} from "./modules/question-bank/questions.js";
export { renderQuestionBankReport } from "./modules/question-bank/report.js";
export {
  testQuestionBank,
  testQuestionBankOnPages,
} from "./modules/question-bank/service.js";
export { collectAnswers } from "./modules/answer-collection/service.js";
export { answerCopiedFromAnApp } from "./modules/answer-collection/app-answer.js";
export { addConnection } from "./modules/answer-collection/connections.js";
export {
  AnswerSchema,
  AssistantSchema,
} from "./modules/answer-collection/schema.js";
export type {
  AnswerCollectionOptionsType,
  AnswerCollectionResultType,
  AnswerType,
  AskRequestType,
  AssistantConnectionType,
  AssistantReplyType,
  AssistantType,
  BuyerLocationType,
  PageGivenType,
  PageSetType,
  WayOfAskingType,
} from "./modules/answer-collection/schema.js";
export {
  listWaves,
  listWavesToCompare,
  readAnswersInWave,
  readWaveSettings,
  saveAnswerInWave,
  saveWaveSettings,
} from "./modules/waves/service.js";
export { collectWave } from "./modules/waves/collect.js";
export { recordCopiedAnswer } from "./modules/waves/record.js";
export { addressesCitedInWave, reportOnWave } from "./modules/waves/report.js";
export {
  waveCollectionAsText,
  waveReportAsText,
} from "./modules/waves/text.js";
export { compareWaves } from "./modules/waves/comparison.js";
export type {
  ControlledAskingType,
  CopiedAnswerToRecordType,
  RecordedAnswerType,
  WaveChangeType,
  WaveCollectionOptionsType,
  WaveCollectionType,
  WaveComparisonType,
  WaveReportOptionsType,
  WaveReportType,
  WaveSettingsType,
} from "./modules/waves/schema.js";
export { reportOnAnswers } from "./modules/answer-reports/service.js";
export { answerReportAsText } from "./modules/answer-reports/text.js";
export { brandRates } from "./modules/answer-reports/rates.js";
export { ratesAsRunsWereAdded } from "./modules/answer-reports/settling.js";
export { namesInTheAnswers } from "./modules/answer-reports/names.js";
export { sitesTheAnswersCited } from "./modules/answer-reports/cited-sites.js";
export {
  searchesAsAQuestionFile,
  searchesTheAssistantsRan,
  wordsAddedToTheSearches,
} from "./modules/answer-reports/searches.js";
export {
  addressesTheAnswersCited,
  citedPagesCheckedForTheBrand,
} from "./modules/answer-reports/cited-pages.js";
export { pageCoverageBesideAnswerRates } from "./modules/answer-reports/page-and-answer.js";
export { ReportListsSchema } from "./modules/answer-reports/schema.js";
export type {
  AnswerReportOptionsType,
  AnswerReportType,
  BrandRateType,
  BrandType,
  CitedPagesType,
  CitedSitesType,
  NamesInTheAnswersType,
  PageBesideAnswersType,
  ReportListsType,
  SettlingType,
  SiteTypesType,
} from "./modules/answer-reports/schema.js";
export type {
  PlaceholderValuesType,
  QuestionBankOnPagesOptionsType,
  QuestionBankOptionsType,
  QuestionBankPageResultType,
  QuestionBankPageType,
  QuestionBankResultType,
  QuestionCoverageType,
} from "./modules/question-bank/schema.js";

export type {
  AnalyzerOptionsType,
  AnalyzerResultType,
  HtmlAnalyzerOptionsType,
  AuditSnapshotType,
  SnapshotReplayOptionsType,
} from "./modules/analyzer/schema.js";
export type {
  AuditResultType,
  CategoryNameType,
  CategoryResultType,
  DomainSignalsType,
  EvidenceTierType,
  FactorResultType,
} from "./modules/audits/schema.js";
export type { StageNameType } from "./modules/audits/stage.js";
export type {
  AiseoConfigType,
  AiseoConfigInputType,
  CategoryWeightType,
  DiffEntryType,
  DomainOptionType,
  EngineProfileType,
  StageWeightType,
} from "./modules/config/schema.js";
export type {
  CategoryDeltaType,
  DiffResultType,
} from "./modules/diff/schema.js";
export type {
  ExternalLinkType,
  ExtractedPageType,
  PageStatsType,
} from "./modules/extractor/schema.js";
export type { FetchResultType } from "./modules/fetcher/schema.js";
export type { RecommendationType } from "./modules/recommendations/schema.js";
export type {
  RenderOptionsType,
  ReportFormatType,
} from "./modules/report/schema.js";
export type {
  GateResultType,
  GradeType,
  ScoreSummaryType,
  StageScoresType,
  StageScoreType,
} from "./modules/scoring/schema.js";
export type {
  SitemapOptionsType,
  SitemapResultType,
  SitemapUrlResultType,
} from "./modules/sitemap/schema.js";
export { FetchError } from "./utils/http.js";
export type { FetchErrorCode } from "./utils/http.js";
export { FindingSchema } from "./modules/findings/schema.js";
export type {
  FindingType,
  FindingLocationType,
} from "./modules/findings/schema.js";
