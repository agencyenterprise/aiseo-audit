import { parsedWith } from "../../utils/validation.js";
import { answerCopiedFromAnApp } from "../answer-collection/app-answer.js";
import {
  CopiedAnswerToRecordSchema,
  type CopiedAnswerToRecordType,
  type RecordedAnswerType,
} from "./schema.js";
import {
  answersPath,
  readAnswersInWave,
  saveAnswerInWave,
  waveNameFor,
} from "./service.js";

export async function recordCopiedAnswer(
  whatWasCopied: CopiedAnswerToRecordType,
): Promise<RecordedAnswerType> {
  const { studyFolder, ...copied } = parsedWith(
    CopiedAnswerToRecordSchema,
    whatWasCopied,
  );
  const wave = copied.wave ?? waveNameFor(new Date());
  const answer = answerCopiedFromAnApp({
    question: copied.question,
    provider: copied.provider,
    model: copied.model,
    text: copied.text,
    webSearch: copied.webSearch ?? null,
    askedAt: copied.askedAt ?? new Date().toISOString(),
    answersAlreadyInTheWave: await readAnswersInWave(studyFolder, wave),
  });
  await saveAnswerInWave(studyFolder, wave, answer);
  return { wave, answersPath: answersPath(studyFolder, wave), answer };
}
