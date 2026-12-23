import { describe, expect, it } from "vitest";
import { analyzeHtml } from "../../../src/modules/analyzer/service.js";
import { refuseToScoreAPageTheSiteDidNotServe } from "../../../src/modules/fetcher/refusal.js";
import type { FetchResultType } from "../../../src/modules/fetcher/schema.js";
import { FetchError } from "../../../src/utils/http.js";

const realPage =
  '<html lang="en"><head><title>Office cleaning</title></head><body><main><h1>Office cleaning</h1><p>We clean offices every night.</p></main></body></html>';
const botChallengePage =
  "<html><head><title>Just a moment...</title></head><body>Checking your browser.</body></html>";

function fetched(overrides: Partial<FetchResultType>): FetchResultType {
  return {
    url: "https://example.com/page",
    finalUrl: "https://example.com/page",
    statusCode: 200,
    contentType: "text/html",
    html: realPage,
    fetchTimeMs: 12,
    source: "network",
    headers: {},
    ...overrides,
  };
}

describe("a page the site did not serve", () => {
  it.each([403, 429])(
    "is not scored when the site answers with HTTP %i",
    (statusCode) => {
      expect(() =>
        refuseToScoreAPageTheSiteDidNotServe(fetched({ statusCode })),
      ).toThrow(`the site refused the request with HTTP ${statusCode}`);
    },
  );

  it("is not scored when the site marks its answer as a bot challenge", () => {
    expect(() =>
      refuseToScoreAPageTheSiteDidNotServe(
        fetched({ headers: { "cf-mitigated": "challenge" } }),
      ),
    ).toThrow("the site answered with a bot challenge");
  });

  it("is not scored when the answer is a bot challenge page", () => {
    expect(() =>
      refuseToScoreAPageTheSiteDidNotServe(fetched({ html: botChallengePage })),
    ).toThrow("the site answered with a bot challenge");
  });

  it("is reported as a fetch error that names the page", () => {
    try {
      refuseToScoreAPageTheSiteDidNotServe(fetched({ statusCode: 403 }));
      expect.unreachable();
    } catch (error) {
      expect(error).toBeInstanceOf(FetchError);
      expect((error as FetchError).code).toBe("REFUSED_BY_SITE");
      expect((error as FetchError).url).toBe("https://example.com/page");
      expect((error as FetchError).message).toContain("No score was produced");
    }
  });

  it("is not scored when supplied HTML is a bot challenge page", () => {
    expect(() =>
      analyzeHtml({ html: botChallengePage, url: "https://example.com/page" }),
    ).toThrow("The page could not be read");
  });
});

describe("a page the site served", () => {
  it("is scored", () => {
    expect(() =>
      refuseToScoreAPageTheSiteDidNotServe(fetched({})),
    ).not.toThrow();
  });

  it.each([404, 500])(
    "is still scored against the fetch gate on HTTP %i",
    (statusCode) => {
      expect(() =>
        refuseToScoreAPageTheSiteDidNotServe(fetched({ statusCode })),
      ).not.toThrow();
    },
  );
});
