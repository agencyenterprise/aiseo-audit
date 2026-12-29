import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { readSavedPages } from "../../../src/modules/site-capture/saved-pages.js";
import {
  captureSite,
  pageUrlsListedIn,
} from "../../../src/modules/site-capture/service.js";
import { makeConfig } from "../../helpers/config.js";

const sitemapUrl = "https://example.com/sitemap.xml";
const officesPage = "https://example.com/offices";
const schoolsPage = "https://example.com/schools";
const clinicsPage = "https://example.com/clinics";
const pagesInTheSitemap = [officesPage, schoolsPage, clinicsPage];
const sitemap = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${pagesInTheSitemap
  .map((pageUrl) => `<url><loc>${pageUrl}</loc></url>`)
  .join("")}</urlset>`;

let folder: string;

beforeEach(async () => {
  folder = await mkdtemp(join(tmpdir(), "aiseo-site-"));
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(folder, { recursive: true, force: true });
});

function serveTheSite(refusedPage?: string) {
  vi.restoreAllMocks();
  return vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    const answer = answerFor(url, refusedPage);
    const response = new Response(answer.body, {
      status: answer.status,
      headers: { "content-type": answer.contentType },
    });
    Object.defineProperty(response, "url", { value: url });
    return response;
  });
}

function answerFor(url: string, refusedPage?: string) {
  if (url === sitemapUrl)
    return { status: 200, contentType: "application/xml", body: sitemap };
  if (url.endsWith("robots.txt"))
    return {
      status: 200,
      contentType: "text/plain",
      body: "User-agent: *\nAllow: /",
    };
  if (url.includes("llms"))
    return { status: 404, contentType: "text/plain", body: "" };
  if (url === refusedPage)
    return { status: 403, contentType: "text/html", body: "Forbidden" };
  return { status: 200, contentType: "text/html", body: pageAt(url) };
}

function pageAt(url: string): string {
  const subject = new URL(url).pathname.slice(1);
  return `<html lang="en"><head><title>Cleaning for ${subject}</title></head><body><main><h1>Cleaning for ${subject}</h1><p>We clean ${subject} every night with trained crews.</p></main></body></html>`;
}

function requestsFor(fetch: ReturnType<typeof serveTheSite>, ending: string) {
  return fetch.mock.calls.filter(([input]) => String(input).endsWith(ending))
    .length;
}

function saveTheSite(overrides = {}) {
  return captureSite(
    { folder, sitemapUrl, pauseBetweenPagesMs: 0, ...overrides },
    makeConfig(),
  );
}

describe("saving a whole site", () => {
  it("saves every page in the sitemap with its audit and the time it was read", async () => {
    serveTheSite();
    const result = await saveTheSite();
    const savedPages = await readSavedPages(folder);

    expect(result.pagesListed).toBe(3);
    expect(result.pagesSavedInThisRun).toBe(3);
    expect(result.pagesLeftToSave).toBe(0);
    expect(savedPages.map((page) => page.url).sort()).toEqual(
      [...pagesInTheSitemap].sort(),
    );
    for (const page of savedPages) {
      expect(Date.parse(page.capturedAt)).not.toBeNaN();
      expect(page.snapshot.fetchResult.html).toContain("Cleaning for");
      expect(page.snapshot.readableText).toContain("trained crews");
      expect(page.audit.overallScore).toBeGreaterThan(0);
    }
  });

  it("lists every saved page with its date in one file", async () => {
    serveTheSite();
    const result = await saveTheSite();
    const index = await readFile(result.indexPath, "utf8");
    const [header, ...rows] = index.trim().split("\n");

    expect(header).toBe("captured_at,address,title,words,score,grade,file");
    expect(rows).toHaveLength(3);
    expect(index).toContain(`"${officesPage}"`);
    expect(index).toContain('"Cleaning for offices"');
  });

  it("checks the site's robots.txt once, not once per page", async () => {
    const fetch = serveTheSite();
    await saveTheSite();
    expect(requestsFor(fetch, "robots.txt")).toBe(1);
  });

  it("does not fetch pages that are already saved", async () => {
    serveTheSite();
    await saveTheSite();
    const fetch = serveTheSite();
    const secondRun = await saveTheSite();

    expect(secondRun.pagesAlreadySaved).toBe(3);
    expect(secondRun.pagesSavedInThisRun).toBe(0);
    expect(requestsFor(fetch, "/offices")).toBe(0);
  });

  it("stops when the site refuses, then continues from there on the next run", async () => {
    serveTheSite(schoolsPage);
    const stoppedRun = await saveTheSite();

    expect(stoppedRun.siteRefusedAt).toBe(schoolsPage);
    expect(stoppedRun.pagesSavedInThisRun).toBe(1);
    expect(stoppedRun.pagesLeftToSave).toBe(2);

    const fetch = serveTheSite();
    const nextRun = await saveTheSite();

    expect(nextRun.pagesAlreadySaved).toBe(1);
    expect(nextRun.pagesSavedInThisRun).toBe(2);
    expect(nextRun.pagesLeftToSave).toBe(0);
    expect(requestsFor(fetch, "/offices")).toBe(0);
  });

  it("saves no more pages in one run than asked", async () => {
    serveTheSite();
    const result = await saveTheSite({ maxPages: 2 });

    expect(result.pagesSavedInThisRun).toBe(2);
    expect(result.pagesLeftToSave).toBe(1);
  });
});

describe("a list of pages", () => {
  it("is read one address per line, each written the way the audit writes it", () => {
    expect(
      pageUrlsListedIn("https://example.com/a\n\n  example.com/b/ \r\n"),
    ).toEqual(["https://example.com/a", "https://example.com/b"]);
  });

  it("refuses a line that is not an address", () => {
    expect(() =>
      pageUrlsListedIn("https://example.com/a\nnot an address"),
    ).toThrow('Invalid URL "not an address" in the list of pages');
  });
});

describe("reading saved pages", () => {
  it("refuses a file that is not a page saved by the site command", async () => {
    await mkdir(join(folder, "pages"), { recursive: true });
    await writeFile(
      join(folder, "pages", "not-a-page.json"),
      JSON.stringify({ url: "https://example.com/", capturedAt: "today" }),
    );
    await expect(readSavedPages(folder)).rejects.toThrow(
      /not-a-page\.json is not a page saved by the site command\. snapshot:/,
    );
  });
});

describe("saving a list of pages", () => {
  it("skips a page whose site refuses and keeps going", async () => {
    serveTheSite(schoolsPage);
    const result = await captureSite(
      { folder, pageUrls: pagesInTheSitemap, pauseBetweenPagesMs: 0 },
      makeConfig(),
    );

    expect(result.siteRefusedAt).toBeNull();
    expect(result.pagesSavedInThisRun).toBe(2);
    expect(result.pagesNotSaved).toEqual([
      {
        url: schoolsPage,
        reason: expect.stringContaining("The page could not be read"),
      },
    ]);
  });

  it.each([
    ["neither a sitemap nor a list of pages", {}],
    [
      "both a sitemap and a list of pages",
      { sitemapUrl, pageUrls: [officesPage] },
    ],
  ])("refuses %s", async (_what, sources) => {
    await expect(
      captureSite({ folder, ...sources }, makeConfig()),
    ).rejects.toThrow(
      "Name a sitemap or a list of pages to save, one of the two.",
    );
  });
});
