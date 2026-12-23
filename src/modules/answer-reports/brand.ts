import type { AnswerType } from "../answer-collection/schema.js";
import type { BrandType } from "./schema.js";

export function namesTheBrand(answer: AnswerType, brand: BrandType): boolean {
  return mentionsTheName(answer.answer, brand.name);
}

export function citesTheBrand(answer: AnswerType, brand: BrandType): boolean {
  return answer.citedUrls.some((url) => isOnTheBrandsSite(url, brand));
}

export function mentionsTheName(text: string, name: string): boolean {
  const nameAsAWholeWord = new RegExp(
    `(?<!\\w)${name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?!\\w)`,
    "i",
  );
  return nameAsAWholeWord.test(text);
}

export function isOnTheBrandsSite(url: string, brand: BrandType): boolean {
  if (!brand.site) return false;
  return isOnTheSite(siteOf(url), brand.site);
}

export function isOnTheSite(site: string, domain: string): boolean {
  const domainWithoutWww = domain.replace(/^www\./, "").toLowerCase();
  return site === domainWithoutWww || site.endsWith(`.${domainWithoutWww}`);
}

export function siteOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return "";
  }
}
