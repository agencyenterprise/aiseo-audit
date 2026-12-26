import { parsedWith } from "../../utils/validation.js";
import { connectionFor } from "./connections.js";
import { createHash } from "node:crypto";
import {
  fingerprintOfPageSet,
  pagesTheAnswerGivesTheAddressOf,
  questionWithPagesToAnswerFrom,
} from "./controlled.js";
import {
  AnswerCollectionOptionsSchema,
  AssistantReplySchema,
  type AnswerCollectionOptionsType,
  type AnswerCollectionResultType,
  type AnswerCollectionSettingsType,
  type AnswerType,
  type AskType,
  type AssistantReplyType,
  type AssistantType,
  type PageSetType,
} from "./schema.js";

const ASKED_LIVE = null;
const WHAT_A_FAILED_CALL_RETURNS: AssistantReplyType = {
  answer: "",
  modelReported: null,
  searches: [],
  sourcesRead: [],
  citedUrls: [],
  reasoningSummary: "",
};

export async function collectAnswers(
  options: AnswerCollectionOptionsType,
): Promise<AnswerCollectionResultType> {
  const settings = parsedWith(AnswerCollectionOptionsSchema, options);
  const answeredBefore = settings.answersAlreadyCollected.filter(
    (answer) => answer.status === "answered",
  );
  const idsAnsweredBefore = new Set(answeredBefore.map((answer) => answer.id));
  const asksLeft = everyAskIn(settings).filter(
    (ask) => !idsAnsweredBefore.has(ask.id),
  );
  let answersCollected = 0;
  const newAnswers = await inParallel(
    asksLeft,
    settings.concurrency,
    async (ask) => {
      settings.signal?.throwIfAborted();
      const answer = await askOnce(ask, settings.signal);
      answersCollected += 1;
      await settings.onAnswer?.({
        answersCollectedInThisRun: answersCollected,
        answersToCollectInThisRun: asksLeft.length,
        answer,
      });
      return answer;
    },
  );
  return {
    answersAlreadyCollected: answeredBefore.length,
    answersCollectedInThisRun: newAnswers.length,
    answersThatFailed: newAnswers.filter((answer) => answer.status === "failed")
      .length,
    answers: [...answeredBefore, ...newAnswers],
  };
}

function everyAskIn(settings: AnswerCollectionSettingsType): AskType[] {
  const pageSetsToAskWith = [
    ...(settings.askLive ? [ASKED_LIVE] : []),
    ...settings.pageSets,
  ];
  return pageSetsToAskWith.flatMap((pageSet) =>
    settings.questions.flatMap((question) =>
      settings.assistants.flatMap((assistant) => {
        const webSearch =
          pageSet === ASKED_LIVE &&
          (assistant.webSearch ?? true) &&
          connectionFor(assistant).canSearchTheWeb;
        return runNumbersUpTo(settings.repeats).map((run) => ({
          id: askId(question, assistant, run, howItIsAsked(pageSet, webSearch)),
          question,
          assistant,
          wayOfAsking: pageSet ? ("controlled" as const) : ("live" as const),
          pageSet,
          webSearch,
          run,
          location: pageSet ? undefined : settings.location,
        }));
      }),
    ),
  );
}

function howItIsAsked(
  pageSet: PageSetType | null,
  webSearch: boolean,
): string[] {
  if (pageSet) return ["controlled", fingerprintOfPageSet(pageSet)];
  return ["live", webSearch ? "web-search" : "no-web-search"];
}

export function askId(
  question: string,
  assistant: Pick<AssistantType, "provider" | "model">,
  run: number,
  howItIsAsked: string[],
): string {
  const questionFingerprint = createHash("sha1")
    .update(question)
    .digest("hex")
    .slice(0, 10);
  return [
    questionFingerprint,
    assistant.provider,
    assistant.model,
    ...howItIsAsked,
    `run-${run}`,
  ].join("--");
}

function runNumbersUpTo(repeats: number): number[] {
  return Array.from({ length: repeats }, (_, index) => index + 1);
}

async function askOnce(
  ask: AskType,
  signal: AbortSignal | undefined,
): Promise<AnswerType> {
  const asked = {
    id: ask.id,
    question: ask.question,
    provider: ask.assistant.provider,
    model: ask.assistant.model,
    wayOfAsking: ask.wayOfAsking,
    pageSet: ask.pageSet?.name ?? null,
    webSearch: ask.webSearch,
    collectedThrough: "api" as const,
    run: ask.run,
    askedAt: new Date().toISOString(),
    ...(ask.location && { location: ask.location }),
  };
  try {
    const reply = parsedWith(
      AssistantReplySchema,
      await connectionFor(ask.assistant).ask({
        question: whatIsSentFor(ask),
        assistant: ask.assistant,
        webSearch: ask.webSearch,
        location: ask.location,
        signal,
      }),
      `The connection for ${ask.assistant.provider} returned a reply that is not in the shared shape.`,
    );
    return {
      ...asked,
      status: "answered",
      ...reply,
      ...evidenceFromTheGivenPages(ask, reply),
      error: null,
    };
  } catch (error) {
    signal?.throwIfAborted();
    return {
      ...asked,
      status: "failed",
      ...WHAT_A_FAILED_CALL_RETURNS,
      error: error instanceof Error ? error.message : String(error),
    };
  }
}

function whatIsSentFor(ask: AskType): string {
  return ask.pageSet
    ? questionWithPagesToAnswerFrom(ask.question, ask.pageSet.pages)
    : ask.question;
}

function evidenceFromTheGivenPages(
  ask: AskType,
  reply: AssistantReplyType,
): Partial<AssistantReplyType> {
  if (!ask.pageSet) return {};
  return {
    sourcesRead: ask.pageSet.pages.map(({ url, title }) => ({ url, title })),
    citedUrls: pagesTheAnswerGivesTheAddressOf(reply.answer, ask.pageSet.pages),
  };
}

async function inParallel<Item, Result>(
  items: Item[],
  atOnce: number,
  work: (item: Item) => Promise<Result>,
): Promise<Result[]> {
  const results = new Array<Result>(items.length);
  let nextIndex = 0;
  const workThroughTheQueue = async () => {
    while (nextIndex < items.length) {
      const index = nextIndex;
      nextIndex += 1;
      results[index] = await work(items[index]);
    }
  };
  await Promise.all(Array.from({ length: atOnce }, workThroughTheQueue));
  return results;
}
