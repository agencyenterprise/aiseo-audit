import type { AnswerType } from "../answer-collection/schema.js";
import { mentionsTheName } from "./brand.js";
import type { BrandType, NamesInTheAnswersType } from "./schema.js";
import { answeredAmong, shareOrNothingForASingleAnswer } from "./tally.js";

export function namesInTheAnswers(
  answers: AnswerType[],
  brand: BrandType,
  otherNames: string[],
): NamesInTheAnswersType {
  const answered = answeredAmong(answers);
  const namesToLookFor = [
    brand.name,
    ...otherNames.filter(
      (name) => name.toLowerCase() !== brand.name.toLowerCase(),
    ),
  ];
  return {
    answersCounted: answered.length,
    names: namesToLookFor
      .map((name) => {
        const answersThatNamedIt = answered.filter((answer) =>
          mentionsTheName(answer.answer, name),
        ).length;
        return {
          name,
          isTheBrand: name === brand.name,
          answersThatNamedIt,
          shareOfAnswers: shareOrNothingForASingleAnswer(
            answersThatNamedIt,
            answered.length,
          ),
        };
      })
      .sort(
        (nameA, nameB) =>
          nameB.answersThatNamedIt - nameA.answersThatNamedIt ||
          nameA.name.localeCompare(nameB.name),
      ),
  };
}
