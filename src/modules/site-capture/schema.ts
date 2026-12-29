import { z } from "zod";
import {
  AnalyzerResultSchema,
  AuditSnapshotSchema,
} from "../analyzer/schema.js";

export const SavedPageSchema = z.object({
  url: z.string(),
  capturedAt: z.string(),
  snapshot: AuditSnapshotSchema,
  audit: AnalyzerResultSchema,
});

export const SiteCaptureProgressSchema = z.object({
  pagesSavedInThisRun: z.number(),
  pagesToSaveInThisRun: z.number(),
  page: SavedPageSchema,
});

export const PageNotSavedSchema = z.object({
  url: z.string(),
  reason: z.string(),
});

export const SiteCaptureResultSchema = z.object({
  folder: z.string(),
  indexPath: z.string(),
  pagesListed: z.number(),
  pagesAlreadySaved: z.number(),
  pagesSavedInThisRun: z.number(),
  pagesNotSaved: z.array(PageNotSavedSchema),
  pagesLeftToSave: z.number(),
  siteRefusedAt: z.string().nullable(),
  warnings: z.array(z.string()),
});

export const SiteCaptureOptionsSchema = z
  .object({
    folder: z.string().min(1),
    sitemapUrl: z.string().optional(),
    pageUrls: z.array(z.string()).optional(),
    pauseBetweenPagesMs: z.number().int().min(0).default(5000),
    maxPages: z.number().int().positive().optional(),
    timeout: z.number().positive().optional(),
    userAgent: z.string().optional(),
    signal: z.instanceof(AbortSignal).optional(),
    onPageSaved: z
      .custom<(progress: z.infer<typeof SiteCaptureProgressSchema>) => void>()
      .optional(),
  })
  .refine(
    (options) => Boolean(options.sitemapUrl) !== Boolean(options.pageUrls),
    { message: "Name a sitemap or a list of pages to save, one of the two." },
  );

export type SavedPageType = z.infer<typeof SavedPageSchema>;
export type SiteCaptureProgressType = z.infer<typeof SiteCaptureProgressSchema>;
export type PageNotSavedType = z.infer<typeof PageNotSavedSchema>;
export type SiteCaptureResultType = z.infer<typeof SiteCaptureResultSchema>;
export type SiteCaptureOptionsType = z.input<typeof SiteCaptureOptionsSchema>;
export type SiteCaptureRequestType = z.infer<typeof SiteCaptureOptionsSchema>;
