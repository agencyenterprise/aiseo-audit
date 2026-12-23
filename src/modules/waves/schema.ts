import { z } from "zod";
import {
  AnswerSchema,
  AssistantSchema,
  BuyerLocationSchema,
  WayOfAskingSchema,
  type AnswerCollectionProgressType,
  type PageSetType,
} from "../answer-collection/schema.js";
import {
  AnswerReportSchema,
  BrandRateSchema,
  BrandSchema,
  ReportListsSchema,
  SettlingSchema,
} from "../answer-reports/schema.js";

export const WaveSettingsSchema = z.object({
  wave: z.string(),
  brand: BrandSchema,
  questions: z.array(z.string()),
  assistants: z.array(AssistantSchema),
  repeats: z.number().int().positive(),
  waysOfAsking: z.array(WayOfAskingSchema),
  pageSets: z.array(z.object({ name: z.string(), pages: z.array(z.string()) })),
  location: BuyerLocationSchema.optional(),
  toolVersion: z.string(),
  savedAt: z.string(),
});

export const WaveOfAnswersSchema = z.object({
  name: z.string(),
  answers: z.array(AnswerSchema),
});

export const WaveChangeSchema = z.object({
  earlier: BrandRateSchema,
  later: BrandRateSchema,
  namedRateChange: z.number().nullable(),
  citedRateChange: z.number().nullable(),
});

export const WaveComparisonSchema = z.object({
  earlierWave: z.string(),
  laterWave: z.string(),
  modelWarnings: z.array(z.string()),
  changes: z.array(WaveChangeSchema),
  askedOnlyInTheEarlierWave: z.array(BrandRateSchema),
  askedOnlyInTheLaterWave: z.array(BrandRateSchema),
});

export const ControlledAskingSchema = z.object({
  pagesFolder: z.string(),
  pageUnderTest: z.string(),
  editedPageHtml: z.string().optional(),
});

export const WaveCollectionSchema = z.object({
  wave: z.string(),
  answersPath: z.string(),
  searchesPath: z.string().nullable(),
  answersAlreadyCollected: z.number(),
  answersCollectedInThisRun: z.number(),
  answersThatFailed: z.number(),
  rates: z.array(BrandRateSchema),
  ratesAsRunsWereAdded: z.array(SettlingSchema).optional(),
});

export const RecordedAnswerSchema = z.object({
  wave: z.string(),
  answersPath: z.string(),
  answer: AnswerSchema,
});

export const WaveReportSchema = AnswerReportSchema.extend({
  changes: WaveComparisonSchema.optional(),
});

const PLACEHOLDER = /\{[a-z_][a-z0-9_]*\}/i;

export const WaveCollectionOptionsSchema = z
  .object({
    studyFolder: z.string().min(1),
    wave: z.string().optional(),
    brand: BrandSchema,
    questions: z
      .array(z.string())
      .min(1, "There are no questions to ask.")
      .superRefine((questions, problems) => {
        const questionWithAPlaceholder = questions.find((question) =>
          PLACEHOLDER.test(question),
        );
        if (questionWithAPlaceholder)
          problems.addIssue({
            code: "custom",
            message: `The question "${questionWithAPlaceholder}" has a placeholder. Write it out in full before asking.`,
          });
      }),
    assistants: z.array(AssistantSchema).min(1, "Name at least one assistant."),
    repeats: z.number().int().positive().optional(),
    settle: z.boolean().default(false),
    askLive: z.boolean().default(true),
    controlled: ControlledAskingSchema.optional(),
    location: BuyerLocationSchema.optional(),
    concurrency: z.number().int().positive().optional(),
    signal: z.instanceof(AbortSignal).optional(),
    onPageSetReady: z.custom<(pageSet: PageSetType) => void>().optional(),
    onAnswer: z
      .custom<
        (progress: AnswerCollectionProgressType) => void | Promise<void>
      >()
      .optional(),
  })
  .refine((options) => options.repeats || options.settle, {
    message: "Say how many times each question is asked.",
  });

export const CopiedAnswerToRecordSchema = z.object({
  studyFolder: z.string().min(1),
  wave: z.string().optional(),
  question: z.string().min(1),
  provider: z.string().min(1),
  model: z.string().min(1),
  text: z.string().min(1),
  webSearch: z.boolean().optional(),
  askedAt: z.string().optional(),
});

export const WaveReportOptionsSchema = z.object({
  studyFolder: z.string().min(1),
  wave: z.string().optional(),
  withWave: z.string().optional(),
  brand: z.string().optional(),
  site: z.string().optional(),
  lists: ReportListsSchema.optional(),
  pagesFolder: z.string().optional(),
  citedPagesFolder: z.string().optional(),
});

export type WaveSettingsType = z.infer<typeof WaveSettingsSchema>;
export type WaveOfAnswersType = z.infer<typeof WaveOfAnswersSchema>;
export type WaveChangeType = z.infer<typeof WaveChangeSchema>;
export type WaveComparisonType = z.infer<typeof WaveComparisonSchema>;
export type ControlledAskingType = z.infer<typeof ControlledAskingSchema>;
export type WaveCollectionType = z.infer<typeof WaveCollectionSchema>;
export type RecordedAnswerType = z.infer<typeof RecordedAnswerSchema>;
export type WaveReportType = z.infer<typeof WaveReportSchema>;
export type WaveCollectionOptionsType = z.input<
  typeof WaveCollectionOptionsSchema
>;
export type WaveCollectionRequestType = z.infer<
  typeof WaveCollectionOptionsSchema
>;
export type CopiedAnswerToRecordType = z.input<
  typeof CopiedAnswerToRecordSchema
>;
export type WaveReportOptionsType = z.input<typeof WaveReportOptionsSchema>;
export type WaveReportRequestType = z.infer<typeof WaveReportOptionsSchema>;
