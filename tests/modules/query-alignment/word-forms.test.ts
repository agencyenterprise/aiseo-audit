import { describe, expect, it } from "vitest";
import {
  measureQueryCoverage,
  termsMissingMostOften,
} from "../../../src/modules/query-alignment/coverage.js";
import { auditQueryAlignment } from "../../../src/modules/query-alignment/index.js";
import { wordFormsOf } from "../../../src/modules/query-alignment/word-forms.js";
import { findFactor } from "../../helpers/factors.js";
import { buildPage } from "../../helpers/page.js";

const cleaningPage =
  "Our cleaning company serves every 5,000 square feet office weekly. We also serve day care centers and schedule a daily check.";

function missingTermsFor(query: string, pageText = cleaningPage): string[] {
  return measureQueryCoverage(query, "", pageText).missingTerms;
}

describe("a query term is found in any of its word forms", () => {
  it.each([
    ["best cleaning companies", "company"],
    ["cleaning for a 5,000 square foot office", "feet"],
    ["office cleaning every week", "weekly"],
    ["cleaning every day", "daily"],
    ["offices cleaned", "office"],
  ])('"%s" is covered by a page that says "%s"', (query, wordOnThePage) => {
    expect(cleaningPage).toContain(wordOnThePage);
    expect(missingTermsFor(query)).toEqual(
      missingTermsFor(query).filter(
        (term) => !wordFormsOf(term).includes(wordOnThePage),
      ),
    );
    expect(
      missingTermsFor(query).some((term) =>
        wordFormsOf(term).includes(wordOnThePage),
      ),
    ).toBe(false);
  });

  it("finds a term the page writes as two words", () => {
    expect(missingTermsFor("daycare cleaning")).not.toContain("daycare");
  });

  it("finds two terms the page writes as one word", () => {
    const missing = missingTermsFor(
      "day care cleaning",
      "We clean every daycare in the city.",
    );
    expect(missing).not.toContain("day");
    expect(missing).not.toContain("care");
  });

  it("still reports a term the page does not have in any form", () => {
    expect(missingTermsFor("private school cleaning")).toEqual([
      "private",
      "school",
    ]);
  });

  it("lists singular, plural and how-often forms of a term", () => {
    expect(wordFormsOf("company")).toContain("companies");
    expect(wordFormsOf("companies")).toContain("company");
    expect(wordFormsOf("foot")).toContain("feet");
    expect(wordFormsOf("week")).toContain("weekly");
    expect(wordFormsOf("weekly")).toContain("week");
  });
});

describe("terms missing across queries", () => {
  it("counts the queries that miss each term, most missed first", () => {
    const perQuery = [
      "private school cleaning",
      "private day care cleaning",
      "school cleaning prices",
      "medical office cleaning",
    ].map((query) => measureQueryCoverage(query, "", cleaningPage));
    expect(termsMissingMostOften(perQuery)).toEqual([
      { term: "private", queryCount: 2 },
      { term: "school", queryCount: 2 },
      { term: "medical", queryCount: 1 },
      { term: "prices", queryCount: 1 },
    ]);
  });

  it("is reported as an unscored diagnostic and saved with the result", () => {
    const page = buildPage(`
      <head><title>Office Cleaning</title></head>
      <body><h1>Office Cleaning</h1><p>Our company cleans offices weekly.</p></body>
    `);
    const result = auditQueryAlignment(page, [
      "private school cleaning companies",
      "private office cleaning every week",
    ]);
    const diagnostic = findFactor(result, "Terms Missing Most Often");
    expect(diagnostic?.status).toBe("info");
    expect(diagnostic?.maxScore).toBe(0);
    expect(diagnostic?.value).toContain("private (2)");
    expect(diagnostic?.value).not.toContain("companies");
    expect(diagnostic?.value).not.toContain("week");
    expect(result.rawData.queryAlignment?.termsMissingMostOften?.[0]).toEqual({
      term: "private",
      queryCount: 2,
    });
  });

  it("says so when no term is missing", () => {
    const page = buildPage(`
      <head><title>Office Cleaning</title></head>
      <body><h1>Office Cleaning</h1><p>Our company cleans offices weekly.</p></body>
    `);
    const result = auditQueryAlignment(page, ["office cleaning companies"]);
    expect(findFactor(result, "Terms Missing Most Often")?.value).toBe(
      "No query term is missing from the body",
    );
  });
});
