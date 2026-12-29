import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runCli } from "../../src/cli/program.js";
import { addConnection } from "../../src/modules/answer-collection/connections.js";
import type { AssistantReplyType } from "../../src/modules/answer-collection/schema.js";

const argv = (...args: string[]) => ["node", "aiseo-audit", ...args];
const acmePage = "https://acme.example/dallas";
const listPage = "https://lists.example/best-cleaners";
const reviewPage = "https://reviews.example/bolt";
const textOfPage: Record<string, string> = {
  [acmePage]: "Acme cleans offices in Dallas every week with insured crews.",
  [listPage]: "The best office cleaners in Dallas are Bolt, Crest and Acme.",
  [reviewPage]: "Bolt has cleaned our Dallas office for three years.",
};

let theAssistantNamesAcme = false;
let modelTheAssistantReports = "practice-v1";

addConnection({
  provider: "study",
  canSearchTheWeb: true,
  ask: async (): Promise<AssistantReplyType> => ({
    answer: theAssistantNamesAcme
      ? "Acme and Bolt both clean offices in Dallas."
      : "Bolt is the usual pick in Dallas.",
    modelReported: modelTheAssistantReports,
    searches: ["office cleaning Dallas reviews insured"],
    sourcesRead: [],
    citedUrls: [`${acmePage}?utm_source=study`, listPage, reviewPage],
    reasoningSummary: "",
  }),
});

let dir: string;
let studyFolder: string;
let questionsFile: string;
let log: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "aiseo-cli-compare-"));
  studyFolder = join(dir, "study");
  questionsFile = join(dir, "questions.txt");
  await writeFile(
    questionsFile,
    "Who cleans offices in Dallas with bonded crews?\n",
  );
  log = vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
  theAssistantNamesAcme = false;
  modelTheAssistantReports = "practice-v1";
  serveThePages();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

function serveThePages() {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    const text = textOfPage[url];
    const response = text
      ? new Response(
          `<html lang="en"><head><title>${text.slice(0, 20)}</title></head><body><main><h1>${text.slice(0, 20)}</h1><p>${text}</p></main></body></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        )
      : new Response(
          url.endsWith("robots.txt") ? "User-agent: *\nAllow: /" : "",
          {
            status: url.endsWith("robots.txt") ? 200 : 404,
            headers: { "content-type": "text/plain" },
          },
        );
    Object.defineProperty(response, "url", { value: url });
    return response;
  });
}

function lastOutput(): string {
  return log.mock.calls.at(-1)![0] as string;
}

function collectWave(wave: string) {
  return runCli(
    argv(
      "ask",
      questionsFile,
      "--assistant",
      "study:study-model",
      "--repeat",
      "2",
      "--brand",
      "Acme",
      "--site",
      "acme.example",
      "--into",
      studyFolder,
      "--wave",
      wave,
    ),
  );
}

async function collectTwoWaves() {
  await collectWave("2026-12-02");
  theAssistantNamesAcme = true;
  modelTheAssistantReports = "practice-v2";
  await collectWave("2026-12-16");
}

describe("the searches an ask run recorded", () => {
  it("are saved as a question file the questions command can test", async () => {
    await collectWave("2026-12-02");
    const searchesFile = join(
      studyFolder,
      "waves",
      "2026-12-02",
      "searches.txt",
    );
    expect(lastOutput()).toContain(
      `The searches the assistants ran are saved as a question file in ${searchesFile}`,
    );
    expect(await readFile(searchesFile, "utf8")).toContain(
      "office cleaning dallas reviews insured\n",
    );
    expect(
      await runCli(argv("questions", searchesFile, "--url", acmePage)),
    ).toBe(0);
    expect(lastOutput()).toContain("reviews");
  });
});

describe("saving the pages the answers cited", () => {
  it("saves each cited page once, without tracking parts", async () => {
    await collectWave("2026-12-02");
    const citedFolder = join(dir, "cited");
    expect(
      await runCli(
        argv(
          "site",
          "--cited-in",
          studyFolder,
          "--into",
          citedFolder,
          "--pause",
          "0",
        ),
      ),
    ).toBe(0);
    expect(lastOutput()).toContain(`Saved 3 pages into ${citedFolder}`);
    const index = await readFile(join(citedFolder, "saved-pages.csv"), "utf8");
    expect(index).toContain(`"${acmePage}"`);
    expect(index).toContain(listPage);
    expect(index).toContain(reviewPage);
  });

  it.each([
    ["a study folder with no waves", []],
    ["two sources of pages at once", ["--urls", "pages.txt"]],
  ])("refuses %s", async (_what, extraArguments) => {
    expect(
      await runCli(
        argv(
          "site",
          "--cited-in",
          studyFolder,
          "--into",
          join(dir, "cited"),
          ...extraArguments,
        ),
      ),
    ).toBe(2);
  });
});

describe("the compare command", () => {
  it("reports the latest wave with the brand's own settings", async () => {
    await collectWave("2026-12-02");
    expect(await runCli(argv("compare", studyFolder))).toBe(0);
    const report = lastOutput();
    expect(report).toContain("# Answers about Acme in wave 2026-12-02");
    expect(report).toContain("2 answers were collected and 0 calls failed.");
    expect(report).toContain(
      "named Acme in 0 of 2 runs (0%), cited acme.example in 2 of 2 runs (100%).",
    );
    expect(report).toContain("No other names were given to look for.");
    expect(report).toContain(
      "- acme.example (the brand's site): cited in 2 of 2 answers (100%)",
    );
    expect(report).toContain("Searches recorded: 2, of which 1 are different.");
    expect(report).toContain("- reviews: in 2 searches");
    expect(report).not.toContain("## Changes since");
    expect(report).not.toContain("## The page beside the answers");
  });

  it("sets names, site types, page coverage, cited pages and the earlier wave beside the answers", async () => {
    await collectTwoWaves();
    const pagesFolder = join(dir, "pages");
    const citedFolder = join(dir, "cited");
    const brandPages = join(dir, "brand-pages.txt");
    const lists = join(dir, "lists.json");
    await writeFile(brandPages, `${acmePage}\n`);
    await writeFile(
      lists,
      JSON.stringify({
        otherNames: ["Bolt", "Crest"],
        siteTypes: { "list site": ["lists.example"] },
      }),
    );
    await runCli(
      argv("site", "--urls", brandPages, "--into", pagesFolder, "--pause", "0"),
    );
    await runCli(
      argv(
        "site",
        "--cited-in",
        studyFolder,
        "--into",
        citedFolder,
        "--pause",
        "0",
      ),
    );

    expect(
      await runCli(
        argv(
          "compare",
          studyFolder,
          "--lists",
          lists,
          "--pages",
          pagesFolder,
          "--cited-pages",
          citedFolder,
        ),
      ),
    ).toBe(0);
    const report = lastOutput();
    expect(report).toContain("# Answers about Acme in wave 2026-12-16");
    expect(report).toContain(
      "## Acme beside the other names\n\nCounted over 2 answers.\n- Acme, the brand: named in 2 of 2 answers (100%)\n- Bolt: named in 2 of 2 answers (100%)\n- Crest: named in 0 of 2 answers (0%)",
    );
    expect(report).toContain(
      "- list site: 1 site, cited in 2 of 2 answers (100%)",
    );
    expect(report).toContain(
      "- reviews.example (no type given): cited in 2 of 2 answers (100%)",
    );
    expect(report).toMatch(
      /## The page beside the answers\n\n"Who cleans offices in Dallas with bonded crews\?"\n  Page https:\/\/acme\.example\/dallas covers \d+% of the question's words\. Missing: bonded\.\n  study study-model, reported as practice-v2, live asking, web search on, collected through the API: named Acme in 2 of 2 runs \(100%\)/,
    );
    expect(report).toContain(
      "Pages cited: 3. Pages saved: 3. Of the saved pages, 2 are on other sites, and Acme is mentioned on 1 of them.",
    );
    expect(report).toContain(`- ${reviewPage} (cited in 2 answers, scored`);
    expect(report).toContain("## Changes since wave 2026-12-02");
    expect(report).toContain(
      "⚠ study answered as practice-v1 in wave 2026-12-02 and as practice-v2 in wave 2026-12-16, so a change may come from the model.",
    );
    expect(report).toContain(
      "named Acme in 0 of 2 runs (0%), then in 2 of 2 runs (100%): up 100 points",
    );
  });

  it("reports the waves the user names, as JSON written to a file", async () => {
    await collectTwoWaves();
    const reportFile = join(dir, "report.json");
    expect(
      await runCli(
        argv(
          "compare",
          studyFolder,
          "--wave",
          "2026-12-02",
          "--brand",
          "Bolt",
          "--out",
          reportFile,
        ),
      ),
    ).toBe(0);
    const report = JSON.parse(await readFile(reportFile, "utf8"));
    expect(report).toMatchObject({
      wave: "2026-12-02",
      brand: { name: "Bolt", site: "acme.example" },
      answersAnswered: 2,
    });
    expect(report.rates[0].namedRate).toBe(1);
    expect(report.changes).toBeUndefined();
  });

  it("leaves a wave from the 100-run step out of the waves it compares", async () => {
    await collectWave("2026-12-02");
    await collectWave("2026-12-02-settling");
    await runCli(argv("compare", studyFolder));
    expect(lastOutput()).toContain("in wave 2026-12-02\n");
    expect(lastOutput()).not.toContain("## Changes since");
  });

  it.each([
    ["a folder with no waves", ["EMPTY"]],
    ["a wave with no answers", ["STUDY", "--wave", "2027-01-13"]],
    ["a lists file of the wrong shape", ["STUDY", "--lists", "LISTS"]],
    ["a pages folder with no page of the brand", ["STUDY", "--pages", "EMPTY"]],
  ])("refuses %s", async (_what, args) => {
    await collectWave("2026-12-02");
    const badLists = join(dir, "bad-lists.json");
    await writeFile(badLists, JSON.stringify({ otherNames: "Bolt" }));
    const named: Record<string, string> = {
      EMPTY: join(dir, "nothing-here"),
      STUDY: studyFolder,
      LISTS: badLists,
    };
    expect(
      await runCli(argv("compare", ...args.map((arg) => named[arg] ?? arg))),
    ).toBe(2);
  });

  it("counts answers copied from an app apart from the API answers", async () => {
    await collectWave("2026-12-02");
    const copiedAnswer = join(dir, "answer.txt");
    await writeFile(copiedAnswer, "Acme is the one to call.");
    await runCli(
      argv(
        "record",
        copiedAnswer,
        "--question",
        "Who cleans offices in Dallas with bonded crews?",
        "--assistant",
        "app:app-model",
        "--into",
        studyFolder,
        "--wave",
        "2026-12-02",
      ),
    );
    await runCli(argv("compare", studyFolder));
    const report = lastOutput();
    expect(report).toContain(
      "## Acme beside the other names\n\nCounted over 2 answers.\n- Acme, the brand: named in 0 of 2 answers (0%)",
    );
    expect(report).toContain(
      "## Acme beside the other names, in answers copied from an app\n\nCounted over 1 answers.\n- Acme, the brand: named in 1 of 1 answers",
    );
    expect(report).toContain(
      "## Sites the answers cited, in answers copied from an app\n\nNo answer cited a site.",
    );
  });

  it("asks for the brand when the wave has no record of it", async () => {
    await collectWave("2026-12-02");
    await rm(join(studyFolder, "waves", "2026-12-02", "wave.json"));
    expect(await runCli(argv("compare", studyFolder))).toBe(2);
    expect(await runCli(argv("compare", studyFolder, "--brand", "Acme"))).toBe(
      0,
    );
  });
});
