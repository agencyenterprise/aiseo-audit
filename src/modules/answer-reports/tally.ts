import type { AnswerType } from "../answer-collection/schema.js";
import type { TallyType } from "./schema.js";

const FEWEST_ANSWERS_THAT_MAKE_A_SHARE = 2;

export function answeredAmong(answers: AnswerType[]): AnswerType[] {
  return answers.filter((answer) => answer.status === "answered");
}

export function mostFrequentFirst(things: string[]): TallyType[] {
  const countOf = new Map<string, number>();
  for (const what of things.filter(Boolean))
    countOf.set(what, (countOf.get(what) ?? 0) + 1);
  return [...countOf]
    .map(([what, count]) => ({ what, count }))
    .sort(
      (tallyA, tallyB) =>
        tallyB.count - tallyA.count || tallyA.what.localeCompare(tallyB.what),
    );
}

export function shareOrNothingForASingleAnswer(
  answersThatMatched: number,
  answers: number,
): number | null {
  return answers >= FEWEST_ANSWERS_THAT_MAKE_A_SHARE
    ? answersThatMatched / answers
    : null;
}
