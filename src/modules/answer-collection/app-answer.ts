import { parsedWith } from "../../utils/validation.js";
import {
  CopiedAnswerSchema,
  type AnswerType,
  type CopiedAnswerType,
} from "./schema.js";
import { askId } from "./service.js";

const LINK = /https?:\/\/[^\s<>"')\]]+/g;
const PUNCTUATION_THAT_ENDS_A_SENTENCE = /[.,;:!?]+$/;

export function answerCopiedFromAnApp(
  whatWasCopied: CopiedAnswerType,
): AnswerType {
  const copied = parsedWith(CopiedAnswerSchema, whatWasCopied);
  const run = nextRunNumberFor(copied);
  return {
    id: askId(copied.question, copied, run, ["live", "app"]),
    question: copied.question,
    provider: copied.provider,
    model: copied.model,
    modelReported: null,
    wayOfAsking: "live",
    pageSet: null,
    webSearch: copied.webSearch,
    collectedThrough: "app",
    run,
    askedAt: copied.askedAt,
    status: "answered",
    answer: copied.text,
    searches: [],
    sourcesRead: [],
    citedUrls: linksIn(copied.text),
    reasoningSummary: "",
    error: null,
  };
}

function nextRunNumberFor(copied: CopiedAnswerType): number {
  const runsAlreadyRecorded = copied.answersAlreadyInTheWave
    .filter(
      (answer) =>
        answer.collectedThrough === "app" &&
        answer.question === copied.question &&
        answer.provider === copied.provider &&
        answer.model === copied.model,
    )
    .map((answer) => answer.run);
  return Math.max(0, ...runsAlreadyRecorded) + 1;
}

function linksIn(text: string): string[] {
  return [
    ...new Set(
      (text.match(LINK) ?? []).map((link) =>
        link.replace(PUNCTUATION_THAT_ENDS_A_SENTENCE, ""),
      ),
    ),
  ];
}
