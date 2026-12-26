import { afterEach, describe, expect, it, vi } from "vitest";
import { addConnection } from "../../../src/modules/answer-collection/connections.js";
import type {
  AskRequestType,
  AssistantReplyType,
} from "../../../src/modules/answer-collection/schema.js";
import {
  fingerprintOfPageSet,
  pagesTheAnswerGivesTheAddressOf,
  questionWithPagesToAnswerFrom,
} from "../../../src/modules/answer-collection/controlled.js";
import { collectAnswers } from "../../../src/modules/answer-collection/service.js";

const acmePage = {
  url: "https://acme.example/dallas",
  title: "Acme in Dallas",
  text: "Acme cleans offices in Dallas five nights a week.",
};
const listPage = {
  url: "https://lists.example/",
  title: "Best cleaners",
  text: "Bolt and Crest are the usual picks.",
};
const withThePage = { name: "with the page", pages: [acmePage, listPage] };
const withoutThePage = { name: "without the page", pages: [listPage] };

const askThePagesAssistant = vi.fn(
  async (request: AskRequestType): Promise<AssistantReplyType> => ({
    answer: request.question.includes(acmePage.url)
      ? "Acme cleans five nights a week (https://acme.example/dallas)."
      : "Bolt and Crest are the usual picks (lists.example).",
    modelReported: "pages-model-v1",
    searches: [],
    sourcesRead: [],
    citedUrls: [],
    reasoningSummary: "",
  }),
);

addConnection({
  provider: "pages",
  canSearchTheWeb: true,
  ask: askThePagesAssistant,
});

afterEach(() => {
  askThePagesAssistant.mockClear();
});

describe("the question sent in controlled asking", () => {
  it("holds the question and every page with its address, title and text", () => {
    const sent = questionWithPagesToAnswerFrom("Who cleans offices?", [
      acmePage,
      listPage,
    ]);
    expect(sent).toContain("using only the pages that follow it");
    expect(sent).toContain("Question: Who cleans offices?");
    expect(sent).toContain(
      "Page 1\nAddress: https://acme.example/dallas\nTitle: Acme in Dallas\n\nAcme cleans offices in Dallas five nights a week.",
    );
    expect(sent).toContain("Page 2\nAddress: https://lists.example/");
  });
});

describe("the pages an answer gives the address of", () => {
  const pages = [
    acmePage,
    listPage,
    { ...acmePage, url: "https://acme.example/dallas-fort-worth" },
    { ...acmePage, url: "https://acme.example/" },
  ];

  it.each([
    ["the full address", "See https://acme.example/dallas."],
    ["the address without its scheme", "See acme.example/dallas for this."],
    ["the address with www", "See www.acme.example/dallas/ for this."],
  ])("finds a page written as %s", (_how, answer) => {
    expect(pagesTheAnswerGivesTheAddressOf(answer, pages)).toEqual([
      "https://acme.example/dallas",
    ]);
  });

  it("does not take a longer address for a shorter one", () => {
    expect(
      pagesTheAnswerGivesTheAddressOf(
        "See https://acme.example/dallas-fort-worth.",
        pages,
      ),
    ).toEqual(["https://acme.example/dallas-fort-worth"]);
  });

  it("does not take another site that ends with the same name", () => {
    expect(
      pagesTheAnswerGivesTheAddressOf("See notacme.example/dallas.", pages),
    ).toEqual([]);
  });
});

describe("the fingerprint of a page set", () => {
  it("changes when the text of a page changes", () => {
    const edited = {
      ...withThePage,
      pages: [{ ...acmePage, text: "Acme is insured and bonded." }, listPage],
    };
    expect(fingerprintOfPageSet(edited)).not.toBe(
      fingerprintOfPageSet(withThePage),
    );
    expect(fingerprintOfPageSet(withThePage)).toBe(
      fingerprintOfPageSet({ ...withThePage }),
    );
  });
});

describe("collecting answers by controlled asking", () => {
  it("asks each question once per page set and run, from the given pages only", async () => {
    const { answers } = await collectAnswers({
      questions: ["Who cleans offices in Dallas?"],
      assistants: [{ provider: "pages", model: "pages-model" }],
      repeats: 2,
      askLive: false,
      pageSets: [withThePage, withoutThePage],
      concurrency: 1,
    });
    expect(askThePagesAssistant).toHaveBeenCalledTimes(4);
    expect(askThePagesAssistant.mock.calls[0][0]).toMatchObject({
      webSearch: false,
      location: undefined,
    });
    expect(askThePagesAssistant.mock.calls[0][0].question).toContain(
      "Address: https://acme.example/dallas",
    );
    expect(askThePagesAssistant.mock.calls[2][0].question).not.toContain(
      "acme.example",
    );
    expect(answers.map((answer) => answer.pageSet)).toEqual([
      "with the page",
      "with the page",
      "without the page",
      "without the page",
    ]);
    expect(answers[0]).toMatchObject({
      question: "Who cleans offices in Dallas?",
      wayOfAsking: "controlled",
      webSearch: false,
      citedUrls: ["https://acme.example/dallas"],
      sourcesRead: [
        { url: "https://acme.example/dallas", title: "Acme in Dallas" },
        { url: "https://lists.example/", title: "Best cleaners" },
      ],
    });
    expect(answers[2].citedUrls).toEqual(["https://lists.example/"]);
  });

  it("asks live as well unless told not to", async () => {
    const { answers } = await collectAnswers({
      questions: ["Who cleans offices in Dallas?"],
      assistants: [{ provider: "pages", model: "pages-model" }],
      repeats: 1,
      pageSets: [withThePage],
    });
    expect(answers.map((answer) => answer.wayOfAsking).sort()).toEqual([
      "controlled",
      "live",
    ]);
  });

  it("asks again when a page in the set was edited", async () => {
    const firstRun = await collectAnswers({
      questions: ["Who cleans offices in Dallas?"],
      assistants: [{ provider: "pages", model: "pages-model" }],
      repeats: 1,
      askLive: false,
      pageSets: [withThePage],
    });
    askThePagesAssistant.mockClear();
    await collectAnswers({
      questions: ["Who cleans offices in Dallas?"],
      assistants: [{ provider: "pages", model: "pages-model" }],
      repeats: 1,
      askLive: false,
      pageSets: [
        {
          ...withThePage,
          pages: [{ ...acmePage, text: "Acme is insured." }, listPage],
        },
      ],
      answersAlreadyCollected: firstRun.answers,
    });
    expect(askThePagesAssistant).toHaveBeenCalledTimes(1);
  });

  it("refuses a page set with no pages", async () => {
    await expect(
      collectAnswers({
        questions: ["Who cleans offices?"],
        assistants: [{ provider: "pages", model: "pages-model" }],
        repeats: 1,
        pageSets: [{ name: "without the page", pages: [] }],
      }),
    ).rejects.toThrow(
      "pageSets.0.pages: A page set needs at least one page to answer from",
    );
  });
});
