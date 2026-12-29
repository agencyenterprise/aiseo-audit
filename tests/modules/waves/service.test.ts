import { appendFile, mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AnswerType } from "../../../src/modules/answer-collection/schema.js";
import {
  listWaves,
  readAnswersInWave,
  readWaveSettings,
  saveAnswerInWave,
  saveWaveSettings,
  waveNameFor,
} from "../../../src/modules/waves/service.js";

let studyFolder: string;

beforeEach(async () => {
  studyFolder = await mkdtemp(join(tmpdir(), "aiseo-waves-"));
});

afterEach(async () => {
  await rm(studyFolder, { recursive: true, force: true });
});

function answer(overrides: Partial<AnswerType>): AnswerType {
  return {
    id: "question-1--practice--model--live--web-search--run-1",
    question: "Who cleans offices?",
    provider: "practice",
    model: "model",
    modelReported: "model-v1",
    wayOfAsking: "live",
    pageSet: null,
    webSearch: true,
    collectedThrough: "api",
    run: 1,
    askedAt: "2026-12-16T10:00:00.000Z",
    status: "answered",
    answer: "Acme.",
    searches: [],
    sourcesRead: [],
    citedUrls: [],
    reasoningSummary: "",
    error: null,
    ...overrides,
  };
}

describe("a dated wave of answers", () => {
  it("is named for the day it is collected", () => {
    expect(waveNameFor(new Date("2026-12-16T23:30:00.000Z"))).toBe(
      "2026-12-16",
    );
  });

  it("keeps every answer saved in it", async () => {
    await saveAnswerInWave(studyFolder, "2026-12-16", answer({}));
    await saveAnswerInWave(
      studyFolder,
      "2026-12-16",
      answer({ id: "second", run: 2 }),
    );
    expect(await readAnswersInWave(studyFolder, "2026-12-16")).toHaveLength(2);
  });

  it("keeps the latest answer when the same ask was saved twice", async () => {
    await saveAnswerInWave(
      studyFolder,
      "2026-12-16",
      answer({ status: "failed", error: "busy" }),
    );
    await saveAnswerInWave(studyFolder, "2026-12-16", answer({}));
    const answers = await readAnswersInWave(studyFolder, "2026-12-16");
    expect(answers).toHaveLength(1);
    expect(answers[0].status).toBe("answered");
  });

  it("keeps a record of how it was collected", async () => {
    const settings = {
      wave: "2026-12-16",
      brand: { name: "Acme", site: "acme.example" },
      questions: ["Who cleans offices?"],
      assistants: [{ provider: "practice", model: "model" }],
      repeats: 20,
      waysOfAsking: ["live" as const],
      pageSets: [],
      toolVersion: "0.0.0",
      savedAt: "2026-12-16T10:00:00.000Z",
    };
    await saveWaveSettings(studyFolder, settings);
    expect(await readWaveSettings(studyFolder, "2026-12-16")).toEqual(settings);
    expect(await readWaveSettings(studyFolder, "2027-01-13")).toBeNull();
  });

  it("refuses a line that is not a saved answer, and says where it is", async () => {
    await saveAnswerInWave(studyFolder, "2026-12-16", answer({}));
    await appendFile(
      join(studyFolder, "waves", "2026-12-16", "answers.jsonl"),
      `${JSON.stringify({ id: "half-written", question: "Who?" })}\n`,
    );
    await expect(readAnswersInWave(studyFolder, "2026-12-16")).rejects.toThrow(
      /Line 2 of .*answers\.jsonl is not an answer saved by the ask command\. provider:/,
    );
  });

  it("refuses a wave record of the wrong shape", async () => {
    await mkdir(join(studyFolder, "waves", "2026-12-16"), { recursive: true });
    await writeFile(
      join(studyFolder, "waves", "2026-12-16", "wave.json"),
      JSON.stringify({ wave: "2026-12-16", brand: "Acme" }),
    );
    await expect(readWaveSettings(studyFolder, "2026-12-16")).rejects.toThrow(
      /wave\.json is not a wave record saved by the ask command\. brand:/,
    );
  });

  it("stays apart from other waves, which are listed in date order", async () => {
    await saveAnswerInWave(studyFolder, "2026-12-30", answer({}));
    await saveAnswerInWave(studyFolder, "2026-12-16", answer({}));
    expect(await listWaves(studyFolder)).toEqual(["2026-12-16", "2026-12-30"]);
    expect(await readAnswersInWave(studyFolder, "2027-01-13")).toEqual([]);
  });
});
