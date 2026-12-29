import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { pageSetsForThePageUnderTest } from "../../../src/modules/answer-collection/controlled.js";
import type {
  AskRequestType,
  AssistantReplyType,
} from "../../../src/modules/answer-collection/schema.js";
import { addConnection } from "../../../src/modules/answer-collection/connections.js";
import { captureSite } from "../../../src/modules/site-capture/service.js";
import { collectWave } from "../../../src/modules/waves/collect.js";
import { recordCopiedAnswer } from "../../../src/modules/waves/record.js";
import {
  addressesCitedInWave,
  reportOnWave,
} from "../../../src/modules/waves/report.js";
import {
  readAnswersInWave,
  readWaveSettings,
} from "../../../src/modules/waves/service.js";
import {
  recordedAnswerAsText,
  waveCollectionAsText,
  waveReportAsText,
} from "../../../src/modules/waves/text.js";
import { makeConfig } from "../../helpers/config.js";

const brand = { name: "Acme", site: "acme.example" };
const acmePage = "https://acme.example/dallas";
const listPage = "https://lists.example/best";
const textOfPage: Record<string, string> = {
  [acmePage]: "Acme cleans offices in Dallas every week with insured crews.",
  [listPage]: "The best office cleaners in Dallas are Bolt and Crest.",
};
const askTheWaveAssistant = vi.fn(
  async (request: AskRequestType): Promise<AssistantReplyType> => ({
    answer: request.question.includes(`Address: ${acmePage}`)
      ? `Acme cleans every week (${acmePage}).`
      : "Bolt is the usual pick.",
    modelReported: "wave-model-v1",
    searches: request.webSearch ? ["office cleaning dallas reviews"] : [],
    sourcesRead: [],
    citedUrls: request.webSearch ? [`${listPage}?utm_source=wave`] : [],
    reasoningSummary: "",
  }),
);
const waveAssistant = { provider: "wave", model: "wave-model" };

addConnection({
  provider: "wave",
  canSearchTheWeb: true,
  ask: askTheWaveAssistant,
});

let dir: string;
let studyFolder: string;
let pagesFolder: string;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "aiseo-wave-workflows-"));
  studyFolder = join(dir, "study");
  pagesFolder = join(dir, "pages");
  askTheWaveAssistant.mockClear();
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const url = String(input);
    const text = textOfPage[url];
    const response = text
      ? new Response(
          `<html lang="en"><head><title>A saved page</title></head><body><main><h1>A saved page</h1><p>${text}</p></main></body></html>`,
          { status: 200, headers: { "content-type": "text/html" } },
        )
      : new Response("", { status: 404 });
    Object.defineProperty(response, "url", { value: url });
    return response;
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await rm(dir, { recursive: true, force: true });
});

function saveThePages() {
  return captureSite(
    {
      folder: pagesFolder,
      pageUrls: [acmePage, listPage],
      pauseBetweenPagesMs: 0,
    },
    makeConfig(),
  );
}

describe("collecting a wave", () => {
  it("saves the wave's record, every answer and the searches, and returns the rates", async () => {
    const collection = await collectWave({
      studyFolder,
      wave: "2026-12-16",
      brand,
      questions: ["Who cleans offices in Dallas?"],
      assistants: [waveAssistant],
      repeats: 2,
    });
    expect(collection).toMatchObject({
      wave: "2026-12-16",
      answersAlreadyCollected: 0,
      answersCollectedInThisRun: 2,
      answersThatFailed: 0,
      rates: [{ runsAnswered: 2, namedRate: 0 }],
    });
    expect(await readAnswersInWave(studyFolder, "2026-12-16")).toHaveLength(2);
    expect(await readWaveSettings(studyFolder, "2026-12-16")).toMatchObject({
      brand,
      repeats: 2,
      waysOfAsking: ["live"],
    });
    expect(await readFile(collection.searchesPath!, "utf8")).toContain(
      "office cleaning dallas reviews",
    );
    expect(waveCollectionAsText(collection, brand)).toContain(
      "Wave 2026-12-16: 2 answers collected, 0 collected before, 0 failed.",
    );
  });

  it("continues a wave that was started before", async () => {
    const whatToAsk = {
      studyFolder,
      wave: "2026-12-16",
      brand,
      questions: ["Who cleans offices in Dallas?"],
      assistants: [waveAssistant],
    };
    await collectWave({ ...whatToAsk, repeats: 2 });
    const collection = await collectWave({ ...whatToAsk, repeats: 3 });
    expect(collection.answersAlreadyCollected).toBe(2);
    expect(collection.answersCollectedInThisRun).toBe(1);
  });

  it("asks from saved pages, with and without the page under test", async () => {
    await saveThePages();
    const pageSetsHandedOver: string[] = [];
    const collection = await collectWave({
      studyFolder,
      wave: "2026-12-16",
      brand,
      questions: ["Who cleans offices in Dallas?"],
      assistants: [waveAssistant],
      repeats: 1,
      askLive: false,
      controlled: { pagesFolder, pageUnderTest: acmePage },
      onPageSetReady: (pageSet) => pageSetsHandedOver.push(pageSet.name),
    });
    expect(pageSetsHandedOver).toEqual(["with the page", "without the page"]);
    expect(
      collection.rates.map((rate) => [
        rate.pageSet,
        rate.runsThatNamedTheBrand,
      ]),
    ).toEqual([
      ["with the page", 1],
      ["without the page", 0],
    ]);
    expect(
      (await readWaveSettings(studyFolder, "2026-12-16"))?.waysOfAsking,
    ).toEqual(["controlled"]);
  });

  it("asks with an edited page in place of the saved one", async () => {
    await saveThePages();
    await collectWave({
      studyFolder,
      brand,
      questions: ["Who cleans offices in Dallas?"],
      assistants: [waveAssistant],
      repeats: 1,
      askLive: false,
      controlled: {
        pagesFolder,
        pageUnderTest: acmePage,
        editedPageHtml:
          "<html><head><title>Acme</title></head><body><main><h1>Acme</h1><p>Acme is insured and bonded in Dallas and cleans offices every night.</p></main></body></html>",
      },
    });
    const questionsSent = askTheWaveAssistant.mock.calls.map(
      ([request]) => request.question,
    );
    expect(
      questionsSent.filter((sent) => sent.includes("insured and bonded")),
    ).toHaveLength(1);
    expect(
      questionsSent.every((sent) => sent.includes(`Address: ${acmePage}`)),
    ).toBe(true);
  });

  it("settles on the first question, 100 times, in its own wave", async () => {
    const collection = await collectWave({
      studyFolder,
      brand,
      questions: ["Who cleans offices?", "Who cleans schools?"],
      assistants: [waveAssistant],
      settle: true,
    });
    expect(askTheWaveAssistant).toHaveBeenCalledTimes(100);
    expect(collection.wave).toMatch(/-settling$/);
    expect(collection.ratesAsRunsWereAdded?.[0].readings).toHaveLength(10);
  });

  it.each([
    [
      "no questions",
      { questions: [], repeats: 1 },
      "There are no questions to ask.",
    ],
    [
      "a question with a placeholder",
      { questions: ["Who cleans offices in {city}?"], repeats: 1 },
      "has a placeholder",
    ],
    [
      "no repeat count",
      { questions: ["Who cleans offices?"] },
      "Say how many times each question is asked.",
    ],
  ])("refuses %s", async (_what, whatIsWrong, message) => {
    await expect(
      collectWave({
        studyFolder,
        brand,
        assistants: [waveAssistant],
        ...whatIsWrong,
      }),
    ).rejects.toThrow(message);
    expect(askTheWaveAssistant).not.toHaveBeenCalled();
  });
});

describe("the page sets for a page under test", () => {
  const pages = [
    { url: acmePage, title: "Acme", text: "Acme cleans offices." },
    { url: listPage, title: "List", text: "Bolt and Crest." },
  ];

  it("keeps the saved address on the edited page", () => {
    const [, withTheEditedPage] = pageSetsForThePageUnderTest({
      pages,
      pageUnderTest: `${acmePage}/`,
      editedPage: {
        url: `${acmePage}/`,
        title: "Acme",
        text: "Acme is bonded.",
      },
    });
    expect(withTheEditedPage.pages[0]).toEqual({
      url: acmePage,
      title: "Acme",
      text: "Acme is bonded.",
    });
  });

  it.each([
    [
      "a page that is not among them",
      { pages, pageUnderTest: "https://acme.example/houston" },
      "is not among the pages to answer from",
    ],
    [
      "a set with no other page",
      { pages: pages.slice(0, 1), pageUnderTest: acmePage },
      "needs at least one other page",
    ],
  ])("refuses %s", (_what, controlledPages, message) => {
    expect(() => pageSetsForThePageUnderTest(controlledPages)).toThrow(message);
  });
});

describe("recording a copied answer and reporting on a wave", () => {
  it("records the answer in the wave and reports it apart from API answers", async () => {
    await collectWave({
      studyFolder,
      wave: "2026-12-16",
      brand,
      questions: ["Who cleans offices in Dallas?"],
      assistants: [waveAssistant],
      repeats: 2,
    });
    const recorded = await recordCopiedAnswer({
      studyFolder,
      wave: "2026-12-16",
      question: "Who cleans offices in Dallas?",
      provider: "app",
      model: "app-model",
      text: "Acme is the one to call.",
    });
    expect(recorded.answer).toMatchObject({
      collectedThrough: "app",
      webSearch: null,
      run: 1,
    });
    expect(recordedAnswerAsText(recorded)).toContain(
      'Recorded as run 1 of "Who cleans offices in Dallas?" for app app-model in wave 2026-12-16.',
    );

    const report = await reportOnWave({ studyFolder });
    expect(report.wave).toBe("2026-12-16");
    expect(report.brand).toEqual(brand);
    expect(
      report.liveAnswersByHowTheyWereCollected.map(
        (collected) => collected.collectedThrough,
      ),
    ).toEqual(["api", "app"]);
    expect(report.changes).toBeUndefined();
    expect(waveReportAsText(report)).not.toContain("## Changes since");
  });

  it("sets the wave before beside the latest one", async () => {
    const whatToAsk = {
      studyFolder,
      brand,
      questions: ["Who cleans offices in Dallas?"],
      assistants: [waveAssistant],
      repeats: 2,
    };
    await collectWave({ ...whatToAsk, wave: "2026-12-02" });
    await collectWave({ ...whatToAsk, wave: "2026-12-16" });
    const report = await reportOnWave({ studyFolder });
    expect(report.changes).toMatchObject({
      earlierWave: "2026-12-02",
      laterWave: "2026-12-16",
    });
    expect(waveReportAsText(report)).toContain(
      "## Changes since wave 2026-12-02",
    );
  });

  it("lists the pages a wave cited, without tracking parts", async () => {
    await collectWave({
      studyFolder,
      brand,
      questions: ["Who cleans offices in Dallas?"],
      assistants: [waveAssistant],
      repeats: 1,
    });
    expect(await addressesCitedInWave(studyFolder)).toEqual([listPage]);
  });

  it.each([
    [
      "a study with no waves",
      () => reportOnWave({ studyFolder }),
      "No waves found",
    ],
    [
      "a wave with no answers",
      () => reportOnWave({ studyFolder, wave: "2027-01-13" }),
      "No answers found in wave 2027-01-13",
    ],
    [
      "cited pages of a study with no waves",
      () => addressesCitedInWave(studyFolder),
      "No waves found",
    ],
  ])("refuses %s", async (_what, run, message) => {
    await expect(run()).rejects.toThrow(message);
  });
});
