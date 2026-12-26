import type { AnswerType } from "../answer-collection/schema.js";
import type { SavedPageType } from "../site-capture/schema.js";
import { isOnTheBrandsSite, mentionsTheName } from "./brand.js";
import type { BrandType, CitedPagesType, TallyType } from "./schema.js";
import { mostFrequentFirst } from "./tally.js";

export function addressesTheAnswersCited(answers: AnswerType[]): string[] {
  return citedAddressesMostCitedFirst(answers).map(({ what }) => what);
}

export function citedPagesCheckedForTheBrand(
  answers: AnswerType[],
  savedPages: SavedPageType[],
  brand: BrandType,
): CitedPagesType {
  const citedAddresses = citedAddressesMostCitedFirst(answers);
  const savedPageAt = new Map(savedPages.map((page) => [page.url, page]));
  const savedCitedPages = citedAddresses.flatMap(({ what: address, count }) => {
    const page = savedPageAt.get(address);
    return page ? [{ page, answersThatCitedIt: count }] : [];
  });
  const pagesOnOtherSites = savedCitedPages
    .filter(({ page }) => !isOnTheBrandsSite(page.url, brand))
    .map(({ page, answersThatCitedIt }) => ({
      url: page.url,
      title: page.audit.rawData.title,
      score: page.audit.overallScore,
      grade: page.audit.grade,
      answersThatCitedIt,
      mentionsTheBrand: mentionsTheName(
        `${page.audit.rawData.title}\n${page.snapshot.readableText ?? ""}`,
        brand.name,
      ),
    }));
  return {
    pagesCited: citedAddresses.length,
    pagesSaved: savedCitedPages.length,
    pagesOnOtherSites: pagesOnOtherSites.length,
    pagesOnOtherSitesThatMentionTheBrand: pagesOnOtherSites.filter(
      (page) => page.mentionsTheBrand,
    ).length,
    pagesOnOtherSitesMostCitedFirst: pagesOnOtherSites,
  };
}

function citedAddressesMostCitedFirst(answers: AnswerType[]): TallyType[] {
  return mostFrequentFirst(
    answers.flatMap((answer) => [
      ...new Set(answer.citedUrls.map(withoutTrackingParts)),
    ]),
  );
}

function withoutTrackingParts(citedUrl: string): string {
  try {
    const address = new URL(citedUrl);
    for (const parameter of [...address.searchParams.keys()])
      if (parameter.startsWith("utm_")) address.searchParams.delete(parameter);
    address.hash = "";
    return address.toString();
  } catch {
    return "";
  }
}
