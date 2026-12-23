import type { MissingTermType } from "../audits/schema.js";
import { STOPWORDS } from "../nlp/constants.js";
import { neighbouringWordsJoined, wordFormsOf, wordsOf } from "./word-forms.js";

export type QueryCoverageType = {
  query: string;
  structuralCoverage: number;
  bodyCoverage: number;
  matchedTerms: string[];
  missingTerms: string[];
};

export function queryContentTerms(query: string): string[] {
  return [
    ...new Set(
      query
        .toLowerCase()
        .replace(/[^a-z0-9\s'-]/g, " ")
        .split(/\s+/)
        .filter((term) => term.length > 2 && !STOPWORDS.has(term)),
    ),
  ];
}

export function measureQueryCoverage(
  query: string,
  structuralText: string,
  bodyText: string,
): QueryCoverageType {
  const terms = queryContentTerms(query);
  const structural = termsFoundIn(structuralText, query, terms);
  const inBody = termsFoundIn(bodyText, query, terms);

  return {
    query,
    structuralCoverage: shareOf(structural.length, terms.length),
    bodyCoverage: shareOf(inBody.length, terms.length),
    matchedTerms: inBody,
    missingTerms: terms.filter((term) => !inBody.includes(term)),
  };
}

export function termsMissingMostOften(
  perQuery: QueryCoverageType[],
): MissingTermType[] {
  const queryCountByTerm = new Map<string, number>();
  for (const term of perQuery.flatMap((coverage) => coverage.missingTerms))
    queryCountByTerm.set(term, (queryCountByTerm.get(term) ?? 0) + 1);
  return [...queryCountByTerm]
    .map(([term, queryCount]) => ({ term, queryCount }))
    .sort(
      (termA, termB) =>
        termB.queryCount - termA.queryCount ||
        termA.term.localeCompare(termB.term),
    );
}

function termsFoundIn(text: string, query: string, terms: string[]): string[] {
  const neighboursJoinedInText = neighbouringWordsJoined(text);
  const termsTheTextWritesAsOneWord = queryTermsTheTextWritesAsOneWord(
    query,
    text,
  );
  return terms.filter(
    (term) =>
      termsTheTextWritesAsOneWord.has(term) ||
      wordFormsOf(term).some(
        (form) =>
          containsWholeWord(text, form) || neighboursJoinedInText.has(form),
      ),
  );
}

function queryTermsTheTextWritesAsOneWord(
  query: string,
  text: string,
): Set<string> {
  const queryWords = wordsOf(query);
  const termsWrittenAsOneWord = new Set<string>();
  queryWords.slice(0, -1).forEach((word, index) => {
    const nextWord = queryWords[index + 1];
    if (!containsWholeWord(text, word + nextWord)) return;
    termsWrittenAsOneWord.add(word);
    termsWrittenAsOneWord.add(nextWord);
  });
  return termsWrittenAsOneWord;
}

function shareOf(covered: number, total: number): number {
  return total > 0 ? covered / total : 0;
}

function containsWholeWord(text: string, term: string): boolean {
  const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(text);
}
