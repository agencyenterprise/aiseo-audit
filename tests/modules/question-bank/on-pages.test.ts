import { afterEach, describe, expect, it, vi } from "vitest";
import { testQuestionBankOnPages } from "../../../src/modules/question-bank/service.js";

const livePage = "https://example.com/offices";
const howToFetch = { timeout: 5000, userAgent: "test" };

afterEach(() => {
  vi.restoreAllMocks();
});

function serveThePage() {
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
    const response = new Response(
      '<html lang="en"><head><title>Office cleaning</title></head><body><main><h1>Office cleaning</h1><p>Our insured crews clean offices every week.</p></main></body></html>',
      { status: 200, headers: { "content-type": "text/html" } },
    );
    Object.defineProperty(response, "url", { value: String(input) });
    return response;
  });
}

describe("testing a question bank on pages", () => {
  it("fetches the live pages it is given and tests every question on them", async () => {
    serveThePage();
    const result = await testQuestionBankOnPages({
      questions: ["Who cleans offices with insured crews?"],
      liveUrls: [livePage],
      ...howToFetch,
    });
    expect(result).toMatchObject({ questionsInTheBank: 1, pagesTested: 1 });
    expect(result.pages[0]).toMatchObject({
      url: livePage,
      questionsWithNothingMissing: 1,
    });
  });

  it.each([
    [
      "no questions",
      { questions: [], liveUrls: [livePage] },
      "There are no questions to test.",
    ],
    [
      "no pages",
      { questions: ["Who cleans offices?"] },
      "No pages to test. Name a folder of saved pages or a live page.",
    ],
  ])("refuses %s", async (_what, whatIsWrong, message) => {
    await expect(
      testQuestionBankOnPages({ ...whatIsWrong, ...howToFetch }),
    ).rejects.toThrow(message);
  });
});
