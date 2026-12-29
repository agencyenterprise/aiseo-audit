import { FetchError } from "../../utils/http.js";
import { isValidUrl, normalizeUrl, originOf } from "../../utils/url.js";
import { parsedWith } from "../../utils/validation.js";
import { analyzeSnapshot, captureUrl } from "../analyzer/service.js";
import type { DomainSignalsType } from "../audits/schema.js";
import type { AiseoConfigType } from "../config/schema.js";
import type { SitemapUrlListType } from "../sitemap/schema.js";
import { listSitemapUrls } from "../sitemap/service.js";
import { isPageSaved, savePage, writeSavedPagesIndex } from "./saved-pages.js";
import {
  SiteCaptureOptionsSchema,
  type PageNotSavedType,
  type SavedPageType,
  type SiteCaptureOptionsType,
  type SiteCaptureRequestType,
  type SiteCaptureResultType,
} from "./schema.js";

export async function captureSite(
  options: SiteCaptureOptionsType,
  config: AiseoConfigType,
): Promise<SiteCaptureResultType> {
  const asked = parsedWith(SiteCaptureOptionsSchema, options);
  const listed = await pagesListedFor(asked, config);
  const pagesNotYetSaved = await keepPagesNotYetSaved(
    listed.urls,
    asked.folder,
  );
  const run = await savePagesUntilTheSiteRefuses(
    pagesNotYetSaved.slice(0, asked.maxPages),
    asked,
    config,
  );
  return {
    folder: asked.folder,
    indexPath: await writeSavedPagesIndex(asked.folder),
    pagesListed: listed.urls.length,
    pagesAlreadySaved: listed.urls.length - pagesNotYetSaved.length,
    pagesLeftToSave: pagesNotYetSaved.length - run.pagesSavedInThisRun,
    warnings: listed.warnings,
    ...run,
  };
}

export function pageUrlsListedIn(listOfPages: string): string[] {
  const pageUrls = listOfPages
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const invalidUrl = pageUrls.find((pageUrl) => !isValidUrl(pageUrl));
  if (invalidUrl)
    throw new Error(`Invalid URL "${invalidUrl}" in the list of pages`);
  return pageUrls.map(normalizeUrl);
}

async function pagesListedFor(
  asked: SiteCaptureRequestType,
  config: AiseoConfigType,
): Promise<Pick<SitemapUrlListType, "urls" | "warnings">> {
  if (!asked.sitemapUrl)
    return { urls: [...new Set(asked.pageUrls)], warnings: [] };
  return listSitemapUrls(
    {
      sitemapUrl: asked.sitemapUrl,
      timeout: asked.timeout,
      userAgent: asked.userAgent,
      signal: asked.signal,
    },
    config,
  );
}

async function keepPagesNotYetSaved(
  pageUrls: string[],
  folder: string,
): Promise<string[]> {
  const pagesNotYetSaved: string[] = [];
  for (const pageUrl of pageUrls)
    if (!(await isPageSaved(folder, pageUrl))) pagesNotYetSaved.push(pageUrl);
  return pagesNotYetSaved;
}

async function savePagesUntilTheSiteRefuses(
  pageUrls: string[],
  asked: SiteCaptureRequestType,
  config: AiseoConfigType,
): Promise<
  Pick<
    SiteCaptureResultType,
    "pagesSavedInThisRun" | "pagesNotSaved" | "siteRefusedAt"
  >
> {
  const pagesNotSaved: PageNotSavedType[] = [];
  const domainSignalsBySite = new Map<string, DomainSignalsType>();
  let pagesSavedInThisRun = 0;
  for (const [index, pageUrl] of pageUrls.entries()) {
    asked.signal?.throwIfAborted();
    if (isOnTheSameSite(pageUrls[index - 1], pageUrl))
      await pause(asked.pauseBetweenPagesMs);
    try {
      const page = await captureAndAudit(
        pageUrl,
        domainSignalsBySite,
        asked,
        config,
      );
      await savePage(asked.folder, page);
      pagesSavedInThisRun += 1;
      asked.onPageSaved?.({
        pagesSavedInThisRun,
        pagesToSaveInThisRun: pageUrls.length,
        page,
      });
    } catch (error) {
      asked.signal?.throwIfAborted();
      if (asked.sitemapUrl && theSiteRefused(error))
        return { pagesSavedInThisRun, pagesNotSaved, siteRefusedAt: pageUrl };
      pagesNotSaved.push({ url: pageUrl, reason: reasonFor(error) });
    }
  }
  return { pagesSavedInThisRun, pagesNotSaved, siteRefusedAt: null };
}

function isOnTheSameSite(
  pageBefore: string | undefined,
  pageUrl: string,
): boolean {
  return pageBefore !== undefined && originOf(pageBefore) === originOf(pageUrl);
}

function pause(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function captureAndAudit(
  pageUrl: string,
  domainSignalsBySite: Map<string, DomainSignalsType>,
  asked: SiteCaptureRequestType,
  config: AiseoConfigType,
): Promise<SavedPageType> {
  const snapshot = await captureUrl(
    {
      url: pageUrl,
      timeout: asked.timeout,
      userAgent: asked.userAgent,
      signal: asked.signal,
      domainSignals: domainSignalsBySite.get(originOf(pageUrl)),
    },
    config,
  );
  domainSignalsBySite.set(
    snapshot.domainSignals.signalsBase,
    snapshot.domainSignals,
  );
  return {
    url: pageUrl,
    capturedAt: new Date().toISOString(),
    snapshot,
    audit: analyzeSnapshot(snapshot),
  };
}

function theSiteRefused(error: unknown): boolean {
  return error instanceof FetchError && error.code === "REFUSED_BY_SITE";
}

function reasonFor(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
