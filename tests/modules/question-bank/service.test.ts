import { describe, expect, it } from "vitest";
import {
  placeholderValuesIn,
  questionsForPage,
  questionsIn,
} from "../../../src/modules/question-bank/questions.js";
import { renderQuestionBankReport } from "../../../src/modules/question-bank/report.js";
import { testQuestionBank } from "../../../src/modules/question-bank/service.js";

const dallasPage = {
  url: "https://example.com/dallas",
  capturedAt: "2026-12-16T10:00:00.000Z",
  html: `<html lang="en"><head><title>Office Cleaning in Dallas</title></head><body><main>
    <h1>Office Cleaning in Dallas</h1>
    <p>Our company cleans every office in Dallas weekly. Each crew is insured.</p>
  </main></body></html>`,
};
const houstonPage = {
  url: "https://example.com/houston",
  html: `<html lang="en"><head><title>Office Cleaning in Houston</title></head><body><main>
    <h1>Office Cleaning in Houston</h1>
    <p>Our company cleans every office in Houston weekly.</p>
  </main></body></html>`,
};

describe("reading a question file", () => {
  it("takes one question per line and skips blank lines and notes", () => {
    expect(
      questionsIn(
        "# buyer questions\noffice cleaning companies\n\n  private school cleaning  \n",
      ),
    ).toEqual(["office cleaning companies", "private school cleaning"]);
  });

  it("reads placeholder values from a file with a header row", () => {
    expect(
      placeholderValuesIn(
        'page,location\nhttps://example.com/dallas,"Dallas, Texas"\nhttps://example.com/houston,"Houston, Texas"\n',
      ),
    ).toEqual([
      { page: "https://example.com/dallas", location: "Dallas, Texas" },
      { page: "https://example.com/houston", location: "Houston, Texas" },
    ]);
  });
});

describe("filling in a question template", () => {
  const values = [
    { page: dallasPage.url, location: "Dallas" },
    { page: houstonPage.url, location: "Houston" },
  ];

  it("fills a placeholder with the value for that page", () => {
    expect(
      questionsForPage(
        ["office cleaning in {location}", "insured cleaning crews"],
        dallasPage.url,
        values,
      ),
    ).toEqual(["office cleaning in Dallas", "insured cleaning crews"]);
  });

  it("fills a placeholder for every page when a value names no page", () => {
    expect(
      questionsForPage(["{facility} cleaning"], dallasPage.url, [
        { facility: "office" },
        { facility: "school" },
      ]),
    ).toEqual(["office cleaning", "school cleaning"]);
  });

  it("leaves out a question whose placeholder has no value for the page", () => {
    expect(
      questionsForPage(
        ["cleaning in {location}"],
        "https://example.com/austin",
        values,
      ),
    ).toEqual([]);
  });
});

describe("testing a question bank against pages", () => {
  const result = testQuestionBank({
    questions: [
      "office cleaning companies in {location}",
      "insured office cleaning",
      "private school cleaning twice a week",
    ],
    pages: [dallasPage, houstonPage],
    placeholderValues: [
      { page: dallasPage.url, location: "Dallas" },
      { page: houstonPage.url, location: "Houston" },
    ],
  });
  const [dallas, houston] = result.pages;

  it("tests every question that applies to each page", () => {
    expect(result.questionsInTheBank).toBe(3);
    expect(result.pagesTested).toBe(2);
    expect(dallas.questionsTested).toBe(3);
    expect(dallas.title).toBe("Office Cleaning in Dallas");
    expect(dallas.capturedAt).toBe("2026-12-16T10:00:00.000Z");
    expect(dallas.questions.map((coverage) => coverage.question)).toContain(
      "office cleaning companies in Dallas",
    );
  });

  it("counts the questions a page fully covers", () => {
    expect(dallas.questionsWithNothingMissing).toBe(2);
    expect(houston.questionsWithNothingMissing).toBe(1);
  });

  it("lists the words each page is missing", () => {
    expect(dallas.termsMissingMostOften.map(({ term }) => term)).toEqual([
      "private",
      "school",
      "twice",
    ]);
    expect(houston.termsMissingMostOften.map(({ term }) => term)).toContain(
      "insured",
    );
  });

  it("ranks the questions each page covers best and worst", () => {
    expect(dallas.bestCoveredQuestions).toHaveLength(2);
    expect(dallas.bestCoveredQuestions[0].bodyCoverage).toBe(1);
    expect(dallas.worstCoveredQuestions).toEqual([
      expect.objectContaining({
        question: "private school cleaning twice a week",
      }),
    ]);
  });

  it("reports a page with no applicable question as untested", () => {
    const untested = testQuestionBank({
      questions: ["cleaning in {location}"],
      pages: [dallasPage],
    }).pages[0];
    expect(untested.questionsTested).toBe(0);
    expect(untested.termsMissingMostOften).toEqual([]);
  });

  it.each(["pretty", "md"] as const)(
    "shows each page's coverage and missing words in %s format",
    (format) => {
      const report = renderQuestionBankReport(result, format);
      expect(report).toContain("Question bank: 3 questions, 2 pages");
      expect(report).toContain("The page has every term for 2 of 3 questions");
      expect(report).toContain("Missing most often: private (1)");
      expect(report).toContain("Worst covered:");
    },
  );

  it("gives the full result as JSON", () => {
    expect(JSON.parse(renderQuestionBankReport(result, "json"))).toEqual(
      result,
    );
  });
});
