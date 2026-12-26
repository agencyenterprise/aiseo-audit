import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runCli } from "../../src/cli/program.js";
import { addConnection } from "../../src/modules/answer-collection/connections.js";
import type {
  AskRequestType,
  AssistantReplyType,
} from "../../src/modules/answer-collection/schema.js";

const argv = (...args: string[]) => ["node", "aiseo-audit", ...args];
const answersThatNameAcmeEveryOtherRun = [
  "Acme is a strong choice for offices.",
  "Bolt and Crest are the usual picks.",
];
const askThePracticeAssistant = vi.fn(
  async (_request: AskRequestType): Promise<AssistantReplyType> => ({
    answer:
      answersThatNameAcmeEveryOtherRun[
        askThePracticeAssistant.mock.calls.length % 2
      ],
    modelReported: "practice-model-v1",
    searches: ["office cleaning reviews"],
    sourcesRead: [],
    citedUrls: ["https://www.acme.example/offices"],
    reasoningSummary: "",
  }),
);

addConnection({
  provider: "practice",
  canSearchTheWeb: true,
  ask: askThePracticeAssistant,
});

let dir: string;
let studyFolder: string;
let questionsFile: string;
let log: ReturnType<typeof vi.spyOn>;
let error: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "aiseo-cli-ask-"));
  studyFolder = join(dir, "study");
  questionsFile = join(dir, "questions.txt");
  await writeFile(questionsFile, "Who cleans offices in Dallas?\n");
  log = vi.spyOn(console, "log").mockImplementation(() => {});
  error = vi.spyOn(console, "error").mockImplementation(() => {});
  askThePracticeAssistant.mockClear();
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

function lastOutput(): string {
  return log.mock.calls.at(-1)![0] as string;
}

function ask(...extraArguments: string[]) {
  return runCli(
    argv(
      "ask",
      questionsFile,
      "--assistant",
      "practice:practice-model",
      "--brand",
      "Acme",
      "--site",
      "acme.example",
      "--into",
      studyFolder,
      "--wave",
      "first-wave",
      "--concurrency",
      "1",
      ...extraArguments,
    ),
  );
}

describe("the ask command", () => {
  it("asks each question as many times as told and saves every answer in the wave", async () => {
    expect(await ask("--repeat", "4")).toBe(0);

    expect(askThePracticeAssistant).toHaveBeenCalledTimes(4);
    const savedAnswers = (
      await readFile(
        join(studyFolder, "waves", "first-wave", "answers.jsonl"),
        "utf8",
      )
    )
      .trim()
      .split("\n")
      .map((line) => JSON.parse(line));
    expect(savedAnswers).toHaveLength(4);
    expect(savedAnswers[0]).toMatchObject({
      question: "Who cleans offices in Dallas?",
      provider: "practice",
      model: "practice-model",
      modelReported: "practice-model-v1",
      wayOfAsking: "live",
      webSearch: true,
      collectedThrough: "api",
    });
  });

  it("reports the share of runs that named and cited the brand", async () => {
    expect(await ask("--repeat", "4")).toBe(0);
    expect(lastOutput()).toContain(
      "Wave first-wave: 4 answers collected, 0 collected before, 0 failed.",
    );
    expect(lastOutput()).toContain(
      "practice practice-model, reported as practice-model-v1, live asking, web search on, collected through the API",
    );
    expect(lastOutput()).toContain(
      "named Acme in 2 of 4 runs (50%), cited acme.example in 4 of 4 runs (100%).",
    );
    expect(error.mock.calls.flat().join("\n")).toContain(
      "Answer 1/4 practice practice-model run 1:",
    );
  });

  it("never shows a single run as a rate", async () => {
    expect(await ask("--repeat", "1")).toBe(0);
    expect(lastOutput()).toMatch(/named Acme in [01] of 1 runs,/);
    expect(lastOutput()).toContain("One run is a reading, not a rate.");
    expect(lastOutput()).not.toContain("%");
  });

  it("does not ask again for answers already in the wave", async () => {
    await ask("--repeat", "2");
    askThePracticeAssistant.mockClear();

    expect(await ask("--repeat", "3", "--json")).toBe(0);
    expect(askThePracticeAssistant).toHaveBeenCalledTimes(1);
    expect(JSON.parse(lastOutput())).toMatchObject({
      wave: "first-wave",
      answersAlreadyCollected: 2,
      answersCollectedInThisRun: 1,
      answersThatFailed: 0,
    });
  });

  it("passes the buyer's place to the assistant and can turn web search off", async () => {
    await ask(
      "--repeat",
      "1",
      "--city",
      "Dallas",
      "--region",
      "Texas",
      "--no-web-search",
    );
    expect(askThePracticeAssistant.mock.calls[0][0]).toMatchObject({
      location: { city: "Dallas", region: "Texas" },
      webSearch: false,
    });
  });

  it("tells the user to run again when an answer fails", async () => {
    askThePracticeAssistant.mockRejectedValueOnce(new Error("HTTP 529: busy"));
    expect(await ask("--repeat", "2")).toBe(1);
    expect(lastOutput()).toContain(
      "Run the same command again to ask the failed ones again.",
    );
  });

  it("says so when no run of a question was answered", async () => {
    askThePracticeAssistant
      .mockRejectedValueOnce(new Error("HTTP 401: no key"))
      .mockRejectedValueOnce(new Error("HTTP 401: no key"));
    expect(await ask("--repeat", "2")).toBe(1);
    expect(lastOutput()).toContain("No run was answered, and 2 calls failed.");
  });

  it("reads assistants from a file", async () => {
    const assistantsFile = join(dir, "assistants.json");
    await writeFile(
      assistantsFile,
      JSON.stringify([{ provider: "practice", model: "second-model" }]),
    );
    expect(await ask("--repeat", "1", "--assistants", assistantsFile)).toBe(0);
    expect(askThePracticeAssistant).toHaveBeenCalledTimes(2);
  });

  it.each([
    [
      "no repeat count",
      ["--brand", "Acme", "--into", "study", "--assistant", "practice:m"],
    ],
    [
      "no brand",
      ["--repeat", "2", "--into", "study", "--assistant", "practice:m"],
    ],
    ["no assistant", ["--repeat", "2", "--brand", "Acme", "--into", "study"]],
    [
      "an assistant without a model",
      [
        "--repeat",
        "2",
        "--brand",
        "Acme",
        "--into",
        "study",
        "--assistant",
        "practice",
      ],
    ],
  ])("refuses to run with %s", async (_what, options) => {
    expect(await runCli(argv("ask", questionsFile, ...options))).toBe(2);
    expect(askThePracticeAssistant).not.toHaveBeenCalled();
  });

  it("records how the wave was collected", async () => {
    await ask("--repeat", "1", "--city", "Dallas");
    const settings = JSON.parse(
      await readFile(
        join(studyFolder, "waves", "first-wave", "wave.json"),
        "utf8",
      ),
    );
    expect(settings).toMatchObject({
      wave: "first-wave",
      brand: { name: "Acme", site: "acme.example" },
      questions: ["Who cleans offices in Dallas?"],
      assistants: [{ provider: "practice", model: "practice-model" }],
      repeats: 1,
      waysOfAsking: ["live"],
      location: { city: "Dallas" },
    });
  });

  describe("with --settle", () => {
    it("asks only the first question 100 times and shows the rate as runs were added", async () => {
      await writeFile(
        questionsFile,
        "Who cleans offices in Dallas?\nWho cleans schools in Dallas?\n",
      );
      expect(
        await runCli(
          argv(
            "ask",
            questionsFile,
            "--assistant",
            "practice:practice-model",
            "--brand",
            "Acme",
            "--into",
            studyFolder,
            "--settle",
          ),
        ),
      ).toBe(0);
      expect(askThePracticeAssistant).toHaveBeenCalledTimes(100);
      expect(
        new Set(
          askThePracticeAssistant.mock.calls.map(
            ([request]) => request.question,
          ),
        ),
      ).toEqual(new Set(["Who cleans offices in Dallas?"]));
      expect(lastOutput()).toMatch(
        /Wave \d{4}-\d{2}-\d{2}-settling: 100 answers/,
      );
      expect(lastOutput()).toContain("after 10 runs: named in");
      expect(lastOutput()).toContain("after 100 runs: named in 50%");
      expect(lastOutput()).toContain(
        "Pass the smallest number of runs after which the rate stops moving as --repeat.",
      );
    });
  });

  describe("by controlled asking", () => {
    const pagesFolder = () => join(dir, "pages");
    const textOfSavedPage: Record<string, string> = {
      "https://acme.example/dallas":
        "Acme cleans offices in Dallas every week with insured crews.",
      "https://lists.example/best":
        "The best office cleaners in Dallas are Bolt and Crest, by review count.",
      "https://empty.example/page": "",
    };

    beforeEach(async () => {
      vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
        const url = String(input);
        const text = textOfSavedPage[url];
        const response =
          text !== undefined
            ? new Response(
                `<html lang="en"><head><title>A saved page</title></head><body><main>${text && `<h1>A saved page</h1><p>${text}</p>`}</main></body></html>`,
                { status: 200, headers: { "content-type": "text/html" } },
              )
            : new Response("", { status: 404 });
        Object.defineProperty(response, "url", { value: url });
        return response;
      });
      const pagesToSave = join(dir, "pages-to-save.txt");
      await writeFile(
        pagesToSave,
        ["https://acme.example/dallas", "https://lists.example/best"].join(
          "\n",
        ),
      );
      await runCli(
        argv(
          "site",
          "--urls",
          pagesToSave,
          "--into",
          pagesFolder(),
          "--pause",
          "0",
        ),
      );
    });

    it("asks once with the page and once without it", async () => {
      expect(
        await ask(
          "--repeat",
          "2",
          "--way",
          "controlled",
          "--pages",
          pagesFolder(),
          "--page",
          "https://acme.example/dallas",
        ),
      ).toBe(0);
      const questionsSent = askThePracticeAssistant.mock.calls.map(
        ([request]) => request.question,
      );
      expect(questionsSent).toHaveLength(4);
      expect(
        questionsSent.filter((sent) =>
          sent.includes("Address: https://acme.example/dallas"),
        ),
      ).toHaveLength(2);
      expect(
        askThePracticeAssistant.mock.calls.every(
          ([request]) => request.webSearch === false,
        ),
      ).toBe(true);
      expect(lastOutput()).toContain(
        "controlled asking with the page, web search off, collected through the API",
      );
      expect(lastOutput()).toContain(
        "controlled asking without the page, web search off, collected through the API",
      );
      expect(error.mock.calls.flat().join("\n")).toContain(
        "Controlled asking with the page hands each assistant 2 pages, about ",
      );
    });

    it("asks with the saved page and with the edited one", async () => {
      const editedPage = join(dir, "edited.html");
      await writeFile(
        editedPage,
        "<html><head><title>Acme in Dallas</title></head><body><main><p>Acme is insured and bonded in Dallas.</p></main></body></html>",
      );
      expect(
        await ask(
          "--repeat",
          "1",
          "--way",
          "controlled",
          "--pages",
          pagesFolder(),
          "--page",
          "https://acme.example/dallas/",
          "--edited-page",
          editedPage,
        ),
      ).toBe(0);
      const questionsSent = askThePracticeAssistant.mock.calls.map(
        ([request]) => request.question,
      );
      expect(questionsSent).toHaveLength(2);
      expect(
        questionsSent.filter((sent) => sent.includes("insured and bonded")),
      ).toHaveLength(1);
      expect(lastOutput()).toContain("controlled asking with the edited page");
      expect(lastOutput()).toContain(
        "controlled asking with the page as saved",
      );
    });

    it("refuses a saved page that has nothing to read", async () => {
      const emptyPage = join(dir, "empty-page.txt");
      await writeFile(emptyPage, "https://empty.example/page\n");
      await runCli(
        argv(
          "site",
          "--urls",
          emptyPage,
          "--into",
          pagesFolder(),
          "--pause",
          "0",
        ),
      );
      expect(
        await ask(
          "--repeat",
          "1",
          "--way",
          "controlled",
          "--pages",
          pagesFolder(),
          "--page",
          "https://acme.example/dallas",
        ),
      ).toBe(2);
      expect(error.mock.calls.flat().join("\n")).toContain(
        "https://empty.example/page has no readable text, so the assistant would have nothing to answer from.",
      );
      expect(askThePracticeAssistant).not.toHaveBeenCalled();
    });

    it("asks live as well with --way both", async () => {
      await ask(
        "--repeat",
        "1",
        "--way",
        "both",
        "--pages",
        pagesFolder(),
        "--page",
        "https://acme.example/dallas",
      );
      expect(askThePracticeAssistant).toHaveBeenCalledTimes(3);
    });

    it.each([
      ["no saved pages folder", ["--way", "controlled"]],
      [
        "a page that is not saved",
        [
          "--way",
          "controlled",
          "--pages",
          "PAGES",
          "--page",
          "https://acme.example/houston",
        ],
      ],
      ["page options without controlled asking", ["--pages", "PAGES"]],
    ])("refuses to run with %s", async (_what, options) => {
      expect(
        await ask(
          "--repeat",
          "1",
          ...options.map((option) =>
            option === "PAGES" ? pagesFolder() : option,
          ),
        ),
      ).toBe(2);
      expect(askThePracticeAssistant).not.toHaveBeenCalled();
    });
  });

  it("says which rules the options broke", async () => {
    expect(
      await runCli(
        argv("ask", questionsFile, "--brand", "Acme", "--into", studyFolder),
      ),
    ).toBe(2);
    const whatWasReported = error.mock.calls.flat().join("\n");
    expect(whatWasReported).toContain(
      "Name at least one assistant with --assistant <provider:model> or --assistants <path>",
    );
    expect(whatWasReported).toContain(
      "Say how many times each question is asked with --repeat <count>",
    );
  });

  it("says how to write an assistant that is written wrongly", async () => {
    expect(
      await runCli(
        argv(
          "ask",
          questionsFile,
          "--assistant",
          "practice",
          "--repeat",
          "1",
          "--brand",
          "Acme",
          "--into",
          studyFolder,
        ),
      ),
    ).toBe(2);
    expect(error.mock.calls.flat().join("\n")).toContain(
      "assistant.0: Write the assistant as provider:model, for example openai:<model>",
    );
  });

  it("refuses a question that still has a placeholder", async () => {
    await writeFile(questionsFile, "Who cleans offices in {location}?\n");
    expect(await ask("--repeat", "1")).toBe(2);
    expect(askThePracticeAssistant).not.toHaveBeenCalled();
  });
});
