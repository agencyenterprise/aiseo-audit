import type { AnswerType } from "../answer-collection/schema.js";
import { queryContentTerms } from "../query-alignment/coverage.js";
import { wordFormsOf } from "../query-alignment/word-forms.js";
import type { AddedWordType, SearchCountType } from "./schema.js";
import { mostFrequentFirst } from "./tally.js";

export function searchesTheAssistantsRan(
  answers: AnswerType[],
): SearchCountType[] {
  return mostFrequentFirst(
    answers.flatMap((answer) =>
      answer.searches.map((search) => search.trim().toLowerCase()),
    ),
  ).map(({ what: search, count: timesRun }) => ({ search, timesRun }));
}

export function wordsAddedToTheSearches(
  answers: AnswerType[],
): AddedWordType[] {
  return mostFrequentFirst(
    answers.flatMap((answer) =>
      answer.searches.flatMap((search) =>
        wordsTheQuestionDidNotHave(search, answer.question),
      ),
    ),
  ).map(({ what: word, count: searches }) => ({ word, searches }));
}

export function searchesAsAQuestionFile(
  answers: AnswerType[],
  waveName: string,
): string {
  return [
    `# Searches the assistants ran in wave ${waveName}, most frequent first.`,
    "# Test them against your pages with the questions command.",
    ...searchesTheAssistantsRan(answers).map(({ search }) => search),
  ].join("\n");
}

function wordsTheQuestionDidNotHave(
  search: string,
  question: string,
): string[] {
  const formsOfTheQuestionsWords = new Set(
    queryContentTerms(question).flatMap(wordFormsOf),
  );
  return queryContentTerms(search).filter(
    (word) =>
      !wordFormsOf(word).some((form) => formsOfTheQuestionsWords.has(form)),
  );
}
