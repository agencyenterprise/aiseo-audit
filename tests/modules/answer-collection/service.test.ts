import { afterEach, describe, expect, it, vi } from "vitest";
import { addConnection } from "../../../src/modules/answer-collection/connections.js";
import type { AssistantReplyType } from "../../../src/modules/answer-collection/schema.js";
import { collectAnswers } from "../../../src/modules/answer-collection/service.js";

const reply: AssistantReplyType = {
  answer: "Acme is a strong choice.",
  modelReported: "practice-model-v1",
  searches: ["office cleaning reviews"],
  sourcesRead: [{ url: "https://acme.example/", title: "Acme" }],
  citedUrls: ["https://acme.example/"],
  reasoningSummary: "",
};
const askThePracticeAssistant = vi.fn(async () => reply);
const practiceAssistant = { provider: "practice", model: "practice-model" };
const assistantThatCannotSearch = { provider: "no-search", model: "plain" };

addConnection({
  provider: "practice",
  canSearchTheWeb: true,
  ask: askThePracticeAssistant,
});
addConnection({
  provider: "no-search",
  canSearchTheWeb: false,
  ask: async () => reply,
});

afterEach(() => {
  askThePracticeAssistant.mockReset().mockResolvedValue(reply);
});

describe("collecting answers", () => {
  it("asks every assistant every question as many times as told", async () => {
    const result = await collectAnswers({
      questions: ["Who cleans offices?", "Who cleans schools?"],
      assistants: [practiceAssistant],
      repeats: 3,
    });
    expect(askThePracticeAssistant).toHaveBeenCalledTimes(6);
    expect(result.answersCollectedInThisRun).toBe(6);
    expect(result.answers.map((answer) => answer.run).sort()).toEqual([
      1, 1, 2, 2, 3, 3,
    ]);
    expect(new Set(result.answers.map((answer) => answer.id)).size).toBe(6);
  });

  it("labels every answer with how it was collected", async () => {
    const { answers } = await collectAnswers({
      questions: ["Who cleans offices?"],
      assistants: [practiceAssistant],
      repeats: 1,
      location: { city: "Dallas" },
    });
    expect(answers[0]).toMatchObject({
      question: "Who cleans offices?",
      provider: "practice",
      model: "practice-model",
      modelReported: "practice-model-v1",
      wayOfAsking: "live",
      webSearch: true,
      collectedThrough: "api",
      run: 1,
      location: { city: "Dallas" },
      status: "answered",
      answer: "Acme is a strong choice.",
      error: null,
    });
    expect(Date.parse(answers[0].askedAt)).not.toBeNaN();
  });

  it("labels an answer as given without web search when the assistant cannot search", async () => {
    const { answers } = await collectAnswers({
      questions: ["Who cleans offices?"],
      assistants: [assistantThatCannotSearch],
      repeats: 1,
    });
    expect(answers[0].webSearch).toBe(false);
  });

  it("keeps a failed call as a failed answer and goes on", async () => {
    askThePracticeAssistant.mockRejectedValueOnce(new Error("HTTP 529: busy"));
    const result = await collectAnswers({
      questions: ["Who cleans offices?"],
      assistants: [practiceAssistant],
      repeats: 2,
      concurrency: 1,
    });
    expect(result.answersThatFailed).toBe(1);
    expect(result.answers.map((answer) => answer.status)).toEqual([
      "failed",
      "answered",
    ]);
    expect(result.answers[0].error).toBe("HTTP 529: busy");
  });

  it("does not ask again for answers already collected, and asks again for failed ones", async () => {
    askThePracticeAssistant.mockRejectedValueOnce(new Error("HTTP 529: busy"));
    const firstRun = await collectAnswers({
      questions: ["Who cleans offices?"],
      assistants: [practiceAssistant],
      repeats: 3,
      concurrency: 1,
    });
    askThePracticeAssistant.mockClear();
    const secondRun = await collectAnswers({
      questions: ["Who cleans offices?"],
      assistants: [practiceAssistant],
      repeats: 3,
      answersAlreadyCollected: firstRun.answers,
    });
    expect(askThePracticeAssistant).toHaveBeenCalledTimes(1);
    expect(secondRun.answersAlreadyCollected).toBe(2);
    expect(secondRun.answersCollectedInThisRun).toBe(1);
    expect(
      secondRun.answers.every((answer) => answer.status === "answered"),
    ).toBe(true);
  });

  it("hands each answer over as soon as it arrives", async () => {
    const answersHandedOver: number[] = [];
    await collectAnswers({
      questions: ["Who cleans offices?"],
      assistants: [practiceAssistant],
      repeats: 2,
      concurrency: 1,
      onAnswer: ({ answersCollectedInThisRun, answersToCollectInThisRun }) => {
        answersHandedOver.push(answersCollectedInThisRun);
        expect(answersToCollectInThisRun).toBe(2);
      },
    });
    expect(answersHandedOver).toEqual([1, 2]);
  });

  it("keeps a reply that is not in the shared shape as a failed answer", async () => {
    askThePracticeAssistant.mockResolvedValueOnce({
      answer: "Acme.",
    } as AssistantReplyType);
    const { answers } = await collectAnswers({
      questions: ["Who cleans offices?"],
      assistants: [practiceAssistant],
      repeats: 1,
    });
    expect(answers[0].status).toBe("failed");
    expect(answers[0].error).toMatch(
      /^The connection for practice returned a reply that is not in the shared shape\. modelReported:/,
    );
  });

  it("keeps each cited link and each source once, whatever the connection returns", async () => {
    askThePracticeAssistant.mockResolvedValueOnce({
      ...reply,
      citedUrls: ["https://acme.example/", "https://acme.example/"],
      sourcesRead: [
        { url: "https://acme.example/", title: "Acme" },
        { url: "https://acme.example/", title: "Acme again" },
      ],
    });
    const { answers } = await collectAnswers({
      questions: ["Who cleans offices?"],
      assistants: [practiceAssistant],
      repeats: 1,
    });
    expect(answers[0].citedUrls).toEqual(["https://acme.example/"]);
    expect(answers[0].sourcesRead).toEqual([
      { url: "https://acme.example/", title: "Acme" },
    ]);
  });

  it("needs a whole number of repeats", async () => {
    await expect(
      collectAnswers({
        questions: ["Who cleans offices?"],
        assistants: [practiceAssistant],
        repeats: 0,
      }),
    ).rejects.toThrow("repeats: must be a whole number of 1 or more");
  });
});
