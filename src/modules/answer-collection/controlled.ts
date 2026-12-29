import { createHash } from "node:crypto";
import { HOW_TO_ANSWER_FROM_THE_PAGES } from "./constants.js";
import type {
  ControlledPagesType,
  PageGivenType,
  PageSetType,
} from "./schema.js";

export function pageSetsForThePageUnderTest({
  pages,
  pageUnderTest,
  editedPage,
}: ControlledPagesType): PageSetType[] {
  const pageTested = pages.find((page) =>
    isTheSameAddress(page.url, pageUnderTest),
  );
  if (!pageTested)
    throw new Error(
      `The page ${pageUnderTest} is not among the pages to answer from. Save it with the site command first.`,
    );
  if (pages.length === 1)
    throw new Error(
      "Controlled asking needs at least one other page beside the page under test.",
    );
  if (!editedPage)
    return [
      { name: "with the page", pages },
      {
        name: "without the page",
        pages: pages.filter((page) => page !== pageTested),
      },
    ];
  return [
    { name: "with the page as saved", pages },
    {
      name: "with the edited page",
      pages: pages.map((page) =>
        page === pageTested ? { ...editedPage, url: pageTested.url } : page,
      ),
    },
  ];
}

export function wordsIn(pageSet: PageSetType): number {
  return pageSet.pages.reduce(
    (words, page) => words + page.text.split(/\s+/).filter(Boolean).length,
    0,
  );
}

export function questionWithPagesToAnswerFrom(
  question: string,
  pages: PageGivenType[],
): string {
  return [
    HOW_TO_ANSWER_FROM_THE_PAGES,
    `Question: ${question}`,
    ...pages.map(pageAsText),
  ].join("\n\n");
}

export function pagesTheAnswerGivesTheAddressOf(
  answer: string,
  pages: PageGivenType[],
): string[] {
  return pages
    .filter((page) => addressAsItMayBeWritten(page.url).test(answer))
    .map((page) => page.url);
}

export function fingerprintOfPageSet(pageSet: PageSetType): string {
  const fingerprint = createHash("sha1").update(pageSet.name);
  for (const page of pageSet.pages)
    fingerprint.update(`\n${page.url}\n${page.text}`);
  return fingerprint.digest("hex").slice(0, 10);
}

function pageAsText(page: PageGivenType, index: number): string {
  return [
    `Page ${index + 1}`,
    `Address: ${page.url}`,
    `Title: ${page.title}`,
    "",
    page.text,
  ].join("\n");
}

function addressAsItMayBeWritten(pageUrl: string): RegExp {
  const addressWithoutSchemeOrEndingSlash = pageUrl
    .replace(/^https?:\/\//i, "")
    .replace(/^www\./i, "")
    .replace(/\/+$/, "")
    .replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(
    `(?<![\\w.-])(?:www\\.)?${addressWithoutSchemeOrEndingSlash}(?!/?[\\w-])`,
    "i",
  );
}

function isTheSameAddress(addressA: string, addressB: string): boolean {
  return withoutEndingSlash(addressA) === withoutEndingSlash(addressB);
}

function withoutEndingSlash(address: string): string {
  return address.replace(/\/+$/, "");
}
