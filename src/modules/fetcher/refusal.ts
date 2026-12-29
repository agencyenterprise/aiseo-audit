import { FetchError } from "../../utils/http.js";
import type { FetchResultType } from "./schema.js";

const STATUSES_A_SITE_SENDS_WHEN_IT_REFUSES = [403, 429];
const BOT_CHALLENGE_HEADER = "cf-mitigated";
const BOT_CHALLENGE_HEADER_VALUE = "challenge";
const BOT_CHALLENGE_PAGE_TITLE =
  /<title[^>]*>\s*Just a moment\.\.\.\s*<\/title>/i;

export function refuseToScoreAPageTheSiteDidNotServe(
  fetchResult: FetchResultType,
): void {
  const refusal = refusalIn(fetchResult);
  if (!refusal) return;
  throw new FetchError(
    "REFUSED_BY_SITE",
    fetchResult.url,
    `The page could not be read: ${refusal}. No score was produced.`,
  );
}

function refusalIn(fetchResult: FetchResultType): string | null {
  if (answeredWithABotChallenge(fetchResult))
    return "the site answered with a bot challenge";
  if (STATUSES_A_SITE_SENDS_WHEN_IT_REFUSES.includes(fetchResult.statusCode))
    return `the site refused the request with HTTP ${fetchResult.statusCode}`;
  return null;
}

function answeredWithABotChallenge({
  headers = {},
  html,
}: FetchResultType): boolean {
  return (
    headers[BOT_CHALLENGE_HEADER]?.toLowerCase() ===
      BOT_CHALLENGE_HEADER_VALUE || BOT_CHALLENGE_PAGE_TITLE.test(html)
  );
}
