import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { runCli } from "../../src/cli/program.js";
import { brandRates } from "../../src/modules/answer-reports/rates.js";
import { readAnswersInWave } from "../../src/modules/waves/service.js";

const argv = (...args: string[]) => ["node", "aiseo-audit", ...args];

let dir: string;
let studyFolder: string;
let answerFile: string;
let log: ReturnType<typeof vi.spyOn>;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "aiseo-cli-record-"));
  studyFolder = join(dir, "study");
  answerFile = join(dir, "answer.txt");
  await writeFile(
    answerFile,
    "Acme is a strong choice (https://www.acme.example/offices). See also https://lists.example/dallas.\n",
  );
  log = vi.spyOn(console, "log").mockImplementation(() => {});
  vi.spyOn(console, "error").mockImplementation(() => {});
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

function record(...extraArguments: string[]) {
  return runCli(
    argv(
      "record",
      answerFile,
      "--question",
      "Who cleans offices in Dallas?",
      "--assistant",
      "chatgpt:app-model",
      "--into",
      studyFolder,
      "--wave",
      "first-wave",
      ...extraArguments,
    ),
  );
}

describe("the record command", () => {
  it("stores the copied answer in the wave, labeled as collected through the app", async () => {
    expect(await record("--asked-at", "2026-12-16T14:30:00Z")).toBe(0);
    const [answer] = await readAnswersInWave(studyFolder, "first-wave");
    expect(answer).toMatchObject({
      question: "Who cleans offices in Dallas?",
      provider: "chatgpt",
      model: "app-model",
      modelReported: null,
      wayOfAsking: "live",
      webSearch: null,
      collectedThrough: "app",
      run: 1,
      askedAt: "2026-12-16T14:30:00.000Z",
      status: "answered",
      citedUrls: [
        "https://www.acme.example/offices",
        "https://lists.example/dallas",
      ],
    });
    expect(answer.answer).toContain("Acme is a strong choice");
    expect(log.mock.calls.at(-1)![0]).toContain(
      'Recorded as run 1 of "Who cleans offices in Dallas?" for chatgpt app-model in wave first-wave.',
    );
    expect(log.mock.calls.at(-1)![0]).toContain(
      "It is labeled as collected through the app, and 2 links were found in it.",
    );
  });

  it("numbers each further copy of the same question as the next run", async () => {
    await record();
    await record("--web-search", "on");
    const answers = await readAnswersInWave(studyFolder, "first-wave");
    expect(answers.map((answer) => answer.run)).toEqual([1, 2]);
    expect(answers[1].webSearch).toBe(true);
  });

  it("is counted apart from answers collected through the API", async () => {
    await record();
    await record();
    const [rate] = brandRates(
      await readAnswersInWave(studyFolder, "first-wave"),
      { name: "Acme", site: "acme.example" },
    );
    expect(rate).toMatchObject({
      collectedThrough: "app",
      runsAnswered: 2,
      namedRate: 1,
      citedRate: 1,
    });
  });

  it.each([
    ["an empty answer file", [], ""],
    ["a time that is not a time", ["--asked-at", "yesterday-ish"], "Acme."],
    ["an unknown web search value", ["--web-search", "maybe"], "Acme."],
  ])("refuses %s", async (_what, options, answerText) => {
    await writeFile(answerFile, answerText);
    expect(await record(...options)).toBe(2);
    expect(await readAnswersInWave(studyFolder, "first-wave")).toEqual([]);
  });
});
