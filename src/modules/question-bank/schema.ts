import { z } from "zod";
import { MissingTermSchema } from "../audits/schema.js";

export const PlaceholderValuesSchema = z.record(z.string(), z.string());

export const QuestionBankPageSchema = z.object({
  url: z.string(),
  html: z.string(),
  capturedAt: z.string().optional(),
});

export const QuestionCoverageSchema = z.object({
  question: z.string(),
  structuralCoverage: z.number(),
  bodyCoverage: z.number(),
  missingTerms: z.array(z.string()),
});

export const QuestionBankPageResultSchema = z.object({
  url: z.string(),
  title: z.string(),
  capturedAt: z.string().optional(),
  questionsTested: z.number(),
  questionsWithNothingMissing: z.number(),
  termsMissingMostOften: z.array(MissingTermSchema),
  bestCoveredQuestions: z.array(QuestionCoverageSchema),
  worstCoveredQuestions: z.array(QuestionCoverageSchema),
  questions: z.array(QuestionCoverageSchema),
});

export const QuestionBankResultSchema = z.object({
  questionsInTheBank: z.number(),
  pagesTested: z.number(),
  pages: z.array(QuestionBankPageResultSchema),
});

export const QuestionBankReportFormatSchema = z.enum(["pretty", "md", "json"]);

export const QuestionBankOptionsSchema = z.object({
  questions: z.array(z.string()),
  pages: z.array(QuestionBankPageSchema),
  placeholderValues: z.array(PlaceholderValuesSchema).default([]),
});

export const QuestionBankOnPagesOptionsSchema = z.object({
  questions: z.array(z.string()).min(1, "There are no questions to test."),
  savedPagesFolder: z.string().optional(),
  liveUrls: z.array(z.string()).default([]),
  placeholderValues: z.array(PlaceholderValuesSchema).default([]),
  timeout: z.number().positive(),
  userAgent: z.string(),
  signal: z.instanceof(AbortSignal).optional(),
});

export type PlaceholderValuesType = z.infer<typeof PlaceholderValuesSchema>;
export type QuestionBankPageType = z.infer<typeof QuestionBankPageSchema>;
export type QuestionCoverageType = z.infer<typeof QuestionCoverageSchema>;
export type QuestionBankPageResultType = z.infer<
  typeof QuestionBankPageResultSchema
>;
export type QuestionBankResultType = z.infer<typeof QuestionBankResultSchema>;
export type QuestionBankReportFormatType = z.infer<
  typeof QuestionBankReportFormatSchema
>;
export type QuestionBankOptionsType = z.input<typeof QuestionBankOptionsSchema>;
export type QuestionBankOnPagesOptionsType = z.input<
  typeof QuestionBankOnPagesOptionsSchema
>;
export type QuestionBankOnPagesRequestType = z.infer<
  typeof QuestionBankOnPagesOptionsSchema
>;
