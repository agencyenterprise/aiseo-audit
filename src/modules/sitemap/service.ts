import { normalizeEvaluationDate } from "../../utils/date.js";
import { scaffold, type XmlNode } from "xml-to-html-converter";
import { httpGet } from "../../utils/http.js";
import { normalizeUrl, originOf } from "../../utils/url.js";
import { VERSION } from "../../version.js";
import {
  analyzeUrlWithSignals,
  fetchDomainSignals,
} from "../analyzer/service.js";
import type { DomainSignalsType } from "../audits/schema.js";
import type { AnalyzerResultType } from "../analyzer/schema.js";
import type { AiseoConfigType } from "../config/schema.js";
import { fetchUrl } from "../fetcher/service.js";
import { computeGrade } from "../scoring/service.js";
import {
  isSuccessResult,
  type SitemapOptionsType,
  type SitemapResultType,
  type SitemapUrlListType,
  type SitemapUrlResultType,
} from "./schema.js";

const MAX_SITEMAP_INDEX_DEPTH = 5;

export async function analyzeSitemap(
  options: SitemapOptionsType,
  config: AiseoConfigType,
): Promise<SitemapResultType> {
  const startTime = Date.now();
  const timeout = options.timeout ?? config.timeout;
  const userAgent = options.userAgent ?? config.userAgent;

  const concurrency = options.concurrency ?? 1;
  const maxUrls = options.maxUrls ?? Infinity;
  if (!Number.isInteger(concurrency) || concurrency < 1 || concurrency > 16)
    throw new Error("concurrency must be an integer from 1 to 16.");
  if (maxUrls !== Infinity && (!Number.isInteger(maxUrls) || maxUrls < 1))
    throw new Error("maxUrls must be a positive integer.");
  const evaluationDate = normalizeEvaluationDate(options.evaluationDate);
  const context = await walkSitemap(options.sitemapUrl, {
    timeout,
    userAgent,
    signal: options.signal,
    maxUrls,
  });
  const urls = [...context.urls];
  if (urls.length === maxUrls)
    context.warnings.push(
      `URL limit applied: auditing at most ${maxUrls} unique pages.`,
    );
  const signalsBase = options.signalsBase ?? originOf(options.sitemapUrl);
  const signalCache = new Map<string, Promise<DomainSignalsType>>();
  const signalsFor = (base: string) => {
    if (!signalCache.has(base))
      signalCache.set(
        base,
        fetchDomainSignals(base, timeout, userAgent, options.signal),
      );
    return signalCache.get(base)!;
  };
  const urlResults: SitemapUrlResultType[] = new Array(urls.length);
  let nextIndex = 0;
  let completed = 0;
  const worker = async () => {
    while (nextIndex < urls.length) {
      options.signal?.throwIfAborted();
      const index = nextIndex++;
      const rawUrl = urls[index];
      try {
        const url = normalizeUrl(rawUrl);
        const fetchResult = await fetchUrl({
          url,
          timeout,
          userAgent,
          signal: options.signal,
        });
        const base =
          options.signalsBase ?? originOf(fetchResult.finalUrl || url);
        const domainSignals = await signalsFor(base);
        options.signal?.throwIfAborted();
        const result = await analyzeUrlWithSignals(
          url,
          fetchResult,
          domainSignals,
          config,
          evaluationDate,
        );
        urlResults[index] = { status: "success", result };
      } catch (error) {
        options.signal?.throwIfAborted();
        urlResults[index] = {
          status: "failed",
          url: rawUrl,
          error: error instanceof Error ? error.message : String(error),
        };
      }
      completed += 1;
      options.onProgress?.({
        completed,
        total: urls.length,
        result: urlResults[index],
      });
    }
  };
  await Promise.all(
    Array.from({ length: Math.min(concurrency, urls.length) }, worker),
  );
  options.signal?.throwIfAborted();

  const successResults = urlResults
    .filter(isSuccessResult)
    .map((r) => r.result);

  const succeededCount = successResults.length;
  const failedCount = urlResults.length - succeededCount;

  const averageScore =
    succeededCount > 0
      ? Math.round(
          successResults.reduce((sum, r) => sum + r.overallScore, 0) /
            succeededCount,
        )
      : 0;

  const averageGrade = computeGrade(averageScore);
  const categoryAverages = computeCategoryAverages(urlResults);
  const hostProfile = computeHostProfile(successResults);

  return {
    sitemapUrl: options.sitemapUrl,
    signalsBase,
    analyzedAt: new Date().toISOString(),
    totalUrls: urlResults.length,
    succeededCount,
    failedCount,
    failedSitemapCount: context.failedSitemapCount,
    averageScore,
    averageGrade,
    categoryAverages,
    hostProfile,
    urlResults,
    warnings: context.warnings,
    meta: {
      version: VERSION,
      analysisDurationMs: Date.now() - startTime,
    },
  };
}

export async function listSitemapUrls(
  options: Pick<
    SitemapOptionsType,
    "sitemapUrl" | "timeout" | "userAgent" | "signal"
  >,
  config: AiseoConfigType,
): Promise<SitemapUrlListType> {
  const context = await walkSitemap(options.sitemapUrl, {
    timeout: options.timeout ?? config.timeout,
    userAgent: options.userAgent ?? config.userAgent,
    signal: options.signal,
    maxUrls: Infinity,
  });
  return {
    urls: [...context.urls],
    warnings: context.warnings,
    failedSitemapCount: context.failedSitemapCount,
  };
}

async function walkSitemap(
  sitemapUrl: string,
  limits: Pick<
    SitemapWalkContext,
    "timeout" | "userAgent" | "signal" | "maxUrls"
  >,
): Promise<SitemapWalkContext> {
  const context: SitemapWalkContext = {
    ...limits,
    visited: new Set(),
    urls: new Set(),
    warnings: [],
    failedSitemapCount: 0,
  };
  await collectSitemapUrls(sitemapUrl, context);
  return context;
}

type SitemapWalkContext = {
  timeout: number;
  userAgent: string;
  signal?: AbortSignal;
  visited: Set<string>;
  urls: Set<string>;
  maxUrls: number;
  warnings: string[];
  failedSitemapCount: number;
};

async function collectSitemapUrls(
  sitemapUrl: string,
  context: SitemapWalkContext,
  depth = 0,
): Promise<void> {
  context.signal?.throwIfAborted();
  if (context.visited.has(sitemapUrl) || context.urls.size >= context.maxUrls)
    return;
  if (context.visited.size >= 1000)
    throw new Error(
      "Sitemap document limit (1000) exceeded. Supply a more focused sitemap.",
    );
  context.visited.add(sitemapUrl);
  const response = await httpGet({
    url: sitemapUrl,
    timeout: context.timeout,
    userAgent: context.userAgent,
    signal: context.signal,
  });
  if (response.status !== 200)
    throw new Error(`Failed to fetch sitemap: HTTP ${response.status}`);
  const nodes = scaffold(response.data);
  if (!hasSitemapIndexNode(nodes)) {
    for (const url of extractLocUrls(nodes)) {
      if (context.urls.size >= context.maxUrls) break;
      context.urls.add(url);
    }
    return;
  }
  if (depth >= MAX_SITEMAP_INDEX_DEPTH) {
    context.failedSitemapCount += 1;
    context.warnings.push(
      `Sitemap index nesting exceeded ${MAX_SITEMAP_INDEX_DEPTH} levels at ${sitemapUrl}; skipping deeper levels`,
    );
    return;
  }
  for (const childUrl of extractLocUrls(nodes)) {
    if (context.urls.size >= context.maxUrls) break;
    try {
      await collectSitemapUrls(childUrl, context, depth + 1);
    } catch (error) {
      context.signal?.throwIfAborted();
      context.failedSitemapCount += 1;
      context.warnings.push(
        `Skipped child sitemap ${childUrl}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}

function hasSitemapIndexNode(nodes: XmlNode[]): boolean {
  for (const node of nodes) {
    if (node.xmlTag === "sitemapindex") return true;
    if (node.children && hasSitemapIndexNode(node.children)) return true;
  }
  return false;
}

function extractLocUrls(nodes: XmlNode[]): string[] {
  const urls: string[] = [];
  collectLocText(nodes, urls);
  return urls;
}

function collectLocText(nodes: XmlNode[], urls: string[]): void {
  for (const node of nodes) {
    if (node.xmlTag === "loc" && node.children) {
      const text = node.children
        .filter((c) => c.role === "textLeaf")
        .map((c) => stripCdata(c.raw))
        .join("")
        .trim();
      if (text) urls.push(text);
    }
    if (node.children) collectLocText(node.children, urls);
  }
}

function stripCdata(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("<![CDATA[") && trimmed.endsWith("]]>")) {
    return trimmed.slice(9, -3);
  }
  return trimmed;
}

function computeCategoryAverages(
  urlResults: SitemapUrlResultType[],
): SitemapResultType["categoryAverages"] {
  const successResults = urlResults
    .filter(isSuccessResult)
    .map((r) => r.result);

  if (successResults.length === 0) return {};

  const categoryTotals: Record<
    string,
    { name: string; totalPct: number; count: number }
  > = {};

  for (const result of successResults) {
    for (const [key, category] of Object.entries(result.categories)) {
      const pct =
        category.maxScore > 0 ? (category.score / category.maxScore) * 100 : 0;

      if (!categoryTotals[key]) {
        categoryTotals[key] = { name: category.name, totalPct: 0, count: 0 };
      }

      categoryTotals[key].totalPct += pct;
      categoryTotals[key].count += 1;
    }
  }

  const averages: SitemapResultType["categoryAverages"] = {};
  for (const [key, totals] of Object.entries(categoryTotals)) {
    averages[key] = {
      name: totals.name,
      averagePct: Math.round(totals.totalPct / totals.count),
    };
  }

  return averages;
}

const HOST_PROFILE_NOTE =
  "Authority signals operate largely at the host level; page-level provenance fixes cannot substitute for consistent site identity.";

function computeHostProfile(
  successResults: AnalyzerResultType[],
): SitemapResultType["hostProfile"] {
  if (successResults.length === 0) return undefined;

  const siteNames = successResults
    .map((result) => result.rawData.entityConsistency?.entityName ?? null)
    .filter((name): name is string => name !== null && name.length > 0);
  const dominantSiteName = mostFrequent(siteNames);
  const siteNameUniformityPct = shareAsPct(
    siteNames.filter((name) => name === dominantSiteName).length,
    successResults.length,
  );

  const organizationSchemaPct = shareAsPct(
    successResults.filter((result) =>
      (result.rawData.structuredDataTypes ?? []).includes("Organization"),
    ).length,
    successResults.length,
  );

  const bylineCoveragePct = shareAsPct(
    successResults.filter((result) =>
      factorScored(result, "Author Attribution"),
    ).length,
    successResults.length,
  );

  const aboutOrContactFound = successResults.some((result) =>
    factorScored(result, "Contact/About Links"),
  );

  return {
    dominantSiteName,
    siteNameUniformityPct,
    organizationSchemaPct,
    bylineCoveragePct,
    aboutOrContactFound,
    note: HOST_PROFILE_NOTE,
  };
}

function mostFrequent(values: string[]): string | null {
  if (values.length === 0) return null;
  const counts = new Map<string, number>();
  for (const value of values) {
    counts.set(value, (counts.get(value) ?? 0) + 1);
  }
  return [...counts.entries()].sort((a, b) => b[1] - a[1])[0][0];
}

function shareAsPct(count: number, total: number): number {
  return total > 0 ? Math.round((count / total) * 100) : 0;
}

function factorScored(result: AnalyzerResultType, factorName: string): boolean {
  return Object.values(result.categories).some((category) =>
    category.factors.some(
      (factor) => factor.name === factorName && factor.score > 0,
    ),
  );
}
