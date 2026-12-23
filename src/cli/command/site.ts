import type { Command } from "commander";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { loadConfigWithPath } from "../../modules/config/service.js";
import {
  pageSavedAsText,
  siteCaptureAsText,
} from "../../modules/site-capture/report.js";
import {
  captureSite,
  pageUrlsListedIn,
} from "../../modules/site-capture/service.js";
import { addressesCitedInWave } from "../../modules/waves/report.js";
import { parsedWith } from "../../utils/validation.js";
import { CountFlagSchema, FetchFlagsSchema, UrlFlagSchema } from "./schema.js";

const EVERY_PAGE_IS_SAVED_EXIT_CODE = 0;
const PAGES_ARE_LEFT_TO_SAVE_EXIT_CODE = 1;

const SiteOptionsSchema = FetchFlagsSchema.extend({
  sitemap: UrlFlagSchema.optional(),
  urls: z.string().optional(),
  citedIn: z.string().optional(),
  wave: z.string().optional(),
  into: z.string(),
  pause: z.coerce.number().int().min(0).optional(),
  maxPages: CountFlagSchema.optional(),
  json: z.boolean().optional(),
}).refine(
  (options) =>
    [options.sitemap, options.urls, options.citedIn].filter(Boolean).length ===
    1,
  {
    message:
      "Pass --sitemap <url>, --urls <path> or --cited-in <study-folder>, one of the three",
  },
);

type SiteOptionsType = z.infer<typeof SiteOptionsSchema>;

export function addSiteCommand(
  program: Command,
  onExit: (code: number) => void,
  signal: AbortSignal,
): void {
  program
    .command("site")
    .description(
      "Save and audit every page of a site, so later tests need no new fetch",
    )
    .option("--sitemap <url>", "Save every page listed in this sitemap")
    .option(
      "--urls <path>",
      "Save the pages listed in this file, one address per line",
    )
    .option(
      "--cited-in <study-folder>",
      "Save the pages cited by the answers the ask command saved in this folder",
    )
    .option(
      "--wave <name>",
      "With --cited-in: the wave whose cited pages are saved; the default is the latest",
    )
    .requiredOption("--into <folder>", "Folder the pages are saved in")
    .option(
      "--pause <ms>",
      "Pause between two pages of the same site; the default is 5000, and 0 turns it off",
    )
    .option("--max-pages <count>", "Save at most this many pages in this run")
    .option("--timeout <ms>", "Request timeout in milliseconds")
    .option("--user-agent <ua>", "Custom User-Agent string")
    .option("--config <path>", "Path to aiseo.config.json config file")
    .option("--json", "Output the run summary as JSON")
    .action(async (rawOptions: unknown) => {
      onExit(await saveSite(rawOptions, signal));
    });
}

async function saveSite(
  rawOptions: unknown,
  signal: AbortSignal,
): Promise<number> {
  const options = parsedWith(SiteOptionsSchema, rawOptions);
  const { config } = await loadConfigWithPath(options.config);
  const result = await captureSite(
    {
      folder: options.into,
      sitemapUrl: options.sitemap,
      pageUrls: await pageUrlsNamedIn(options),
      pauseBetweenPagesMs: options.pause,
      maxPages: options.maxPages,
      timeout: options.timeout,
      userAgent: options.userAgent,
      signal,
      onPageSaved: (progress) => console.error(pageSavedAsText(progress)),
    },
    config,
  );
  for (const warning of result.warnings) console.error(`⚠ ${warning}`);
  console.log(
    options.json ? JSON.stringify(result, null, 2) : siteCaptureAsText(result),
  );
  return result.pagesLeftToSave === 0
    ? EVERY_PAGE_IS_SAVED_EXIT_CODE
    : PAGES_ARE_LEFT_TO_SAVE_EXIT_CODE;
}

async function pageUrlsNamedIn(
  options: SiteOptionsType,
): Promise<string[] | undefined> {
  if (options.urls)
    return pageUrlsListedIn(await readFile(options.urls, "utf8"));
  if (options.citedIn)
    return addressesCitedInWave(options.citedIn, options.wave);
  return undefined;
}
