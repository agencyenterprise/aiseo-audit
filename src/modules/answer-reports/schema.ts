import { z } from "zod";
import {
  AnswerSchema,
  CollectedThroughSchema,
  WayOfAskingSchema,
} from "../answer-collection/schema.js";
import { QuestionBankPageSchema } from "../question-bank/schema.js";
import { SavedPageSchema } from "../site-capture/schema.js";

export const BrandSchema = z.object({
  name: z.string().min(1),
  site: z.string().optional(),
});

export const BrandRateSchema = z.object({
  question: z.string(),
  provider: z.string(),
  model: z.string(),
  modelsReported: z.array(z.string()),
  wayOfAsking: WayOfAskingSchema,
  pageSet: z.string().nullable(),
  webSearch: z.boolean().nullable(),
  collectedThrough: CollectedThroughSchema,
  runsAnswered: z.number(),
  runsThatFailed: z.number(),
  runsThatNamedTheBrand: z.number(),
  runsThatCitedTheBrand: z.number(),
  namedRate: z.number().nullable(),
  citedRate: z.number().nullable(),
});

export const RateReadingSchema = z.object({
  runs: z.number(),
  namedRate: z.number(),
  citedRate: z.number(),
});

export const SettlingSchema = z.object({
  question: z.string(),
  provider: z.string(),
  model: z.string(),
  readings: z.array(RateReadingSchema),
});

export const NameCountSchema = z.object({
  name: z.string(),
  isTheBrand: z.boolean(),
  answersThatNamedIt: z.number(),
  shareOfAnswers: z.number().nullable(),
});

export const NamesInTheAnswersSchema = z.object({
  answersCounted: z.number(),
  names: z.array(NameCountSchema),
});

export const SiteTypesSchema = z.record(z.string(), z.array(z.string()));

export const CitedSiteSchema = z.object({
  site: z.string(),
  type: z.string(),
  answersThatCitedIt: z.number(),
  shareOfAnswers: z.number().nullable(),
});

export const CitedSiteTypeCountSchema = z.object({
  type: z.string(),
  sites: z.number(),
  answersThatCitedIt: z.number(),
  shareOfAnswers: z.number().nullable(),
});

export const CitedSitesSchema = z.object({
  answersCounted: z.number(),
  types: z.array(CitedSiteTypeCountSchema),
  sites: z.array(CitedSiteSchema),
});

export const SearchCountSchema = z.object({
  search: z.string(),
  timesRun: z.number(),
});

export const AddedWordSchema = z.object({
  word: z.string(),
  searches: z.number(),
});

export const CitedPageSchema = z.object({
  url: z.string(),
  title: z.string(),
  score: z.number(),
  grade: z.string(),
  answersThatCitedIt: z.number(),
  mentionsTheBrand: z.boolean(),
});

export const CitedPagesSchema = z.object({
  pagesCited: z.number(),
  pagesSaved: z.number(),
  pagesOnOtherSites: z.number(),
  pagesOnOtherSitesThatMentionTheBrand: z.number(),
  pagesOnOtherSitesMostCitedFirst: z.array(CitedPageSchema),
});

export const PageCoverageSchema = z.object({
  url: z.string(),
  title: z.string(),
  bodyCoverage: z.number(),
  missingTerms: z.array(z.string()),
});

export const PageBesideAnswersSchema = z.object({
  question: z.string(),
  bestCoveringPage: PageCoverageSchema.nullable(),
  rates: z.array(BrandRateSchema),
});

export const ReportListsSchema = z.object({
  otherNames: z.array(z.string()).default([]),
  siteTypes: SiteTypesSchema.default({}),
});

export const AnswersCollectedOneWaySchema = z.object({
  collectedThrough: CollectedThroughSchema,
  names: NamesInTheAnswersSchema,
  citedSites: CitedSitesSchema,
});

export const AnswerReportSchema = z.object({
  wave: z.string(),
  brand: BrandSchema,
  answersAnswered: z.number(),
  answersThatFailed: z.number(),
  rates: z.array(BrandRateSchema),
  liveAnswersByHowTheyWereCollected: z.array(AnswersCollectedOneWaySchema),
  searches: z.array(SearchCountSchema),
  wordsAddedToSearches: z.array(AddedWordSchema),
  pagesBesideAnswers: z.array(PageBesideAnswersSchema).optional(),
  citedPages: CitedPagesSchema.optional(),
});

export const TallySchema = z.object({
  what: z.string(),
  count: z.number(),
});

export const AnswerReportOptionsSchema = z.object({
  wave: z.string(),
  answers: z.array(AnswerSchema),
  brand: BrandSchema,
  lists: ReportListsSchema.default({ otherNames: [], siteTypes: {} }),
  pagesOfTheBrand: z.array(QuestionBankPageSchema).optional(),
  citedPages: z.array(SavedPageSchema).optional(),
});

export type { CollectedThroughType } from "../answer-collection/schema.js";
export type BrandType = z.infer<typeof BrandSchema>;
export type BrandRateType = z.infer<typeof BrandRateSchema>;
export type RateReadingType = z.infer<typeof RateReadingSchema>;
export type SettlingType = z.infer<typeof SettlingSchema>;
export type NameCountType = z.infer<typeof NameCountSchema>;
export type NamesInTheAnswersType = z.infer<typeof NamesInTheAnswersSchema>;
export type SiteTypesType = z.infer<typeof SiteTypesSchema>;
export type CitedSiteType = z.infer<typeof CitedSiteSchema>;
export type CitedSiteTypeCountType = z.infer<typeof CitedSiteTypeCountSchema>;
export type CitedSitesType = z.infer<typeof CitedSitesSchema>;
export type SearchCountType = z.infer<typeof SearchCountSchema>;
export type AddedWordType = z.infer<typeof AddedWordSchema>;
export type CitedPageType = z.infer<typeof CitedPageSchema>;
export type CitedPagesType = z.infer<typeof CitedPagesSchema>;
export type PageCoverageType = z.infer<typeof PageCoverageSchema>;
export type PageBesideAnswersType = z.infer<typeof PageBesideAnswersSchema>;
export type ReportListsType = z.infer<typeof ReportListsSchema>;
export type AnswerReportType = z.infer<typeof AnswerReportSchema>;
export type TallyType = z.infer<typeof TallySchema>;
export type AnswerReportOptionsType = z.input<typeof AnswerReportOptionsSchema>;
