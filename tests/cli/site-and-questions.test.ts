import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runCli } from "../../src/cli/program.js";

const sitemapUrl = "https://example.com/sitemap.xml";
const officesPage = "https://example.com/offices";
const schoolsPage = "https://example.com/schools";
const sitemap = `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>${officesPage}</loc></url><url><loc>${schoolsPage}</loc></url></urlset>`;
const argv = (...args: string[]) => ["node", "aiseo-audit", ...args];

let dir: string;
let siteFolder: string;
let log: ReturnType<typeof vi.spyOn>;
let error: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "aiseo-cli-site-"));
  siteFolder = join(dir, "site");
  log = vi.spyOn(console, "log").mockImplementation(() => {});
  error = vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

function serveTheSite(refusedPage?: string) {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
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
  const subject = new URL(url).pathname.slice(1);
  return {
    status: 200,
    contentType: "text/html",
    body: `<html lang="en"><head><title>Cleaning for ${subject}</title></head><body><main><h1>Cleaning for ${subject}</h1><p>Our company cleans ${subject} every week with insured crews.</p></main></body></html>`,
  };
}

function lastOutput(): string {
  return log.mock.calls.at(-1)![0] as string;
}

function saveTheSite(...extraArguments: string[]) {
  return runCli(
    argv(
      "site",
      "--sitemap",
      sitemapUrl,
      "--into",
      siteFolder,
      "--pause",
      "0",
      ...extraArguments,
    ),
  );
}

describe("the site command", () => {
  it("saves every page of a sitemap and says where they are listed", async () => {
    serveTheSite();
    expect(await saveTheSite()).toBe(0);

    expect(lastOutput()).toContain(`Saved 2 pages into ${siteFolder}`);
    expect(lastOutput()).toContain("saved-pages.csv");
    expect(
      await readFile(join(siteFolder, "saved-pages.csv"), "utf8"),
    ).toContain(officesPage);
    expect(error.mock.calls.flat().join("\n")).toContain(
      `Saved 1/2 ${officesPage}`,
    );
  });

  it("tells the user to run again when the site refuses", async () => {
    serveTheSite(schoolsPage);
    expect(await saveTheSite()).toBe(1);

    expect(lastOutput()).toContain(
      `The site refused the request at ${schoolsPage}. Run the same command again to continue.`,
    );
    expect(lastOutput()).toContain("1 pages are left to save.");
  });

  it("gives the run summary as JSON", async () => {
    serveTheSite();
    expect(await saveTheSite("--json")).toBe(0);
    expect(JSON.parse(lastOutput())).toMatchObject({
      pagesListed: 2,
      pagesSavedInThisRun: 2,
      pagesLeftToSave: 0,
    });
  });

  it("saves the pages listed in a file", async () => {
    serveTheSite();
    const listOfPages = join(dir, "pages.txt");
    await writeFile(listOfPages, `${officesPage}\n\n${schoolsPage}\n`);

    expect(
      await runCli(
        argv(
          "site",
          "--urls",
          listOfPages,
          "--into",
          siteFolder,
          "--pause",
          "0",
        ),
      ),
    ).toBe(0);
    expect(lastOutput()).toContain("Saved 2 pages");
  });

  it("needs a sitemap or a list of pages, and not both", async () => {
    expect(await runCli(argv("site", "--into", siteFolder))).toBe(2);
    expect(
      await runCli(
        argv(
          "site",
          "--sitemap",
          sitemapUrl,
          "--urls",
          "pages.txt",
          "--into",
          siteFolder,
        ),
      ),
    ).toBe(2);
  });
});

describe("the questions command", () => {
  let questionsFile: string;

  beforeEach(async () => {
    questionsFile = join(dir, "questions.txt");
    await writeFile(
      questionsFile,
      "# what buyers ask\ninsured cleaning companies\nprivate cleaning twice a week\n",
    );
  });

  it("tests a question file against saved pages without fetching again", async () => {
    serveTheSite();
    await saveTheSite();
    const fetch = vi.spyOn(globalThis, "fetch");
    fetch.mockClear();
    fetch.mockRejectedValue(new Error("Unexpected network access"));

    expect(
      await runCli(argv("questions", questionsFile, "--against", siteFolder)),
    ).toBe(0);
    expect(lastOutput()).toContain("Question bank: 2 questions, 2 pages");
    expect(lastOutput()).toContain(
      "The page has every term for 1 of 2 questions",
    );
    expect(lastOutput()).toContain(
      "Missing most often: private (1), twice (1)",
    );
    expect(fetch).not.toHaveBeenCalled();
  });

  it("tests a question file against a live page", async () => {
    serveTheSite();
    expect(
      await runCli(
        argv("questions", questionsFile, "--url", officesPage, "--json"),
      ),
    ).toBe(0);
    const result = JSON.parse(lastOutput());
    expect(result.pagesTested).toBe(1);
    expect(result.pages[0].url).toBe(officesPage);
    expect(result.pages[0].questionsWithNothingMissing).toBe(1);
  });

  it("fills in placeholders from a values file", async () => {
    serveTheSite();
    await writeFile(questionsFile, "cleaning for {facility}\n");
    const valuesFile = join(dir, "values.csv");
    await writeFile(
      valuesFile,
      `page,facility\n${officesPage},offices\n${schoolsPage},schools\n`,
    );

    expect(
      await runCli(
        argv(
          "questions",
          questionsFile,
          "--url",
          officesPage,
          "--values",
          valuesFile,
          "--json",
        ),
      ),
    ).toBe(0);
    expect(
      JSON.parse(lastOutput()).pages[0].questions.map(
        (coverage: { question: string }) => coverage.question,
      ),
    ).toEqual(["cleaning for offices"]);
  });

  it("writes the report to a file", async () => {
    serveTheSite();
    const reportPath = join(dir, "questions.md");
    expect(
      await runCli(
        argv(
          "questions",
          questionsFile,
          "--url",
          officesPage,
          "--out",
          reportPath,
        ),
      ),
    ).toBe(0);
    expect(await readFile(reportPath, "utf8")).toContain(
      "# Question bank: 2 questions, 1 pages",
    );
  });

  it("needs pages to test", async () => {
    expect(await runCli(argv("questions", questionsFile))).toBe(2);
  });
});

describe("the page audit command", () => {
  it("still audits a page when no other command is named", async () => {
    serveTheSite();
    expect(await runCli(argv(officesPage, "--json"))).toBe(0);
    expect(JSON.parse(lastOutput()).url).toBe(officesPage);
  });
});
