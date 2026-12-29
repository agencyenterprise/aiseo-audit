import type { AnswerType } from "../answer-collection/schema.js";
import { isOnTheSite, siteOf } from "./brand.js";
import type { BrandType, CitedSitesType, SiteTypesType } from "./schema.js";
import {
  answeredAmong,
  mostFrequentFirst,
  shareOrNothingForASingleAnswer,
} from "./tally.js";

export const THE_BRANDS_OWN_SITE = "the brand's site";
export const NO_TYPE_GIVEN = "no type given";

export function sitesTheAnswersCited(
  answers: AnswerType[],
  brand: BrandType,
  siteTypes: SiteTypesType,
): CitedSitesType {
  const answered = answeredAmong(answers);
  const typeOf = (site: string) => typeOfSite(site, brand, siteTypes);
  const shareOfAnswers = (answersThatCitedIt: number) =>
    shareOrNothingForASingleAnswer(answersThatCitedIt, answered.length);
  const sites = mostFrequentFirst(answered.flatMap(sitesCitedIn)).map(
    ({ what: site, count }) => ({
      site,
      type: typeOf(site),
      answersThatCitedIt: count,
      shareOfAnswers: shareOfAnswers(count),
    }),
  );
  const types = mostFrequentFirst(
    answered.flatMap((answer) => [
      ...new Set(sitesCitedIn(answer).map(typeOf)),
    ]),
  ).map(({ what: type, count }) => ({
    type,
    sites: sites.filter((site) => site.type === type).length,
    answersThatCitedIt: count,
    shareOfAnswers: shareOfAnswers(count),
  }));
  return { answersCounted: answered.length, types, sites };
}

function sitesCitedIn(answer: AnswerType): string[] {
  return [...new Set(answer.citedUrls.map(siteOf).filter(Boolean))];
}

function typeOfSite(
  site: string,
  brand: BrandType,
  siteTypes: SiteTypesType,
): string {
  if (brand.site && isOnTheSite(site, brand.site)) return THE_BRANDS_OWN_SITE;
  const typeGiven = Object.entries(siteTypes).find(([, domains]) =>
    domains.some((domain) => isOnTheSite(site, domain)),
  );
  return typeGiven ? typeGiven[0] : NO_TYPE_GIVEN;
}
