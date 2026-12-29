import { pageSetsForThePageUnderTest } from "../answer-collection/controlled.js";
import type {
  AnswerType,
  PageGivenType,
  PageSetType,
} from "../answer-collection/schema.js";
import { collectAnswers } from "../answer-collection/service.js";
import { brandRates } from "../answer-reports/rates.js";
import { searchesAsAQuestionFile } from "../answer-reports/searches.js";
import { ratesAsRunsWereAdded } from "../answer-reports/settling.js";
import { extractPage } from "../extractor/service.js";
import { readSavedPages } from "../site-capture/saved-pages.js";
import { parsedWith } from "../../utils/validation.js";
import { VERSION } from "../../version.js";
import {
  WaveCollectionOptionsSchema,
  type ControlledAskingType,
  type WaveCollectionOptionsType,
  type WaveCollectionRequestType,
  type WaveCollectionType,
  type WaveSettingsType,
} from "./schema.js";
import {
  answersPath,
  readAnswersInWave,
  saveAnswerInWave,
  saveSearchesAsAQuestionFile,
  saveWaveSettings,
  settlingWaveNameFor,
  waveNameFor,
} from "./service.js";

const RUNS_THAT_SHOW_WHERE_THE_RATE_SETTLES = 100;

export async function collectWave(
  options: WaveCollectionOptionsType,
): Promise<WaveCollectionType> {
  const asked = parsedWith(WaveCollectionOptionsSchema, options);
  const { studyFolder, brand } = asked;
  const pageSets = asked.controlled ? await pageSetsFor(asked.controlled) : [];
  for (const pageSet of pageSets) asked.onPageSetReady?.(pageSet);
  const settings = settingsOf(asked, pageSets);
  const { wave } = settings;
  await saveWaveSettings(studyFolder, settings);
  const { answers, ...counts } = await collectAnswers({
    questions: settings.questions,
    assistants: settings.assistants,
    repeats: settings.repeats,
    askLive: asked.askLive,
    pageSets,
    location: settings.location,
    concurrency: asked.concurrency,
    signal: asked.signal,
    answersAlreadyCollected: await readAnswersInWave(studyFolder, wave),
    onAnswer: async (progress) => {
      await saveAnswerInWave(studyFolder, wave, progress.answer);
      await asked.onAnswer?.(progress);
    },
  });
  return {
    wave,
    answersPath: answersPath(studyFolder, wave),
    searchesPath: await searchesSavedAsAQuestionFile(
      studyFolder,
      wave,
      answers,
    ),
    ...counts,
    rates: brandRates(answers, brand),
    ...(asked.settle && {
      ratesAsRunsWereAdded: ratesAsRunsWereAdded(answers, brand),
    }),
  };
}

function settingsOf(
  asked: WaveCollectionRequestType,
  pageSets: PageSetType[],
): WaveSettingsType {
  const today = new Date();
  return {
    wave:
      asked.wave ??
      (asked.settle ? settlingWaveNameFor(today) : waveNameFor(today)),
    brand: asked.brand,
    questions: asked.settle ? asked.questions.slice(0, 1) : asked.questions,
    assistants: asked.assistants,
    repeats: asked.repeats ?? RUNS_THAT_SHOW_WHERE_THE_RATE_SETTLES,
    waysOfAsking: [
      ...(asked.askLive ? (["live"] as const) : []),
      ...(pageSets.length > 0 ? (["controlled"] as const) : []),
    ],
    pageSets: pageSets.map(({ name, pages }) => ({
      name,
      pages: pages.map((page) => page.url),
    })),
    ...(asked.location && { location: asked.location }),
    toolVersion: VERSION,
    savedAt: today.toISOString(),
  };
}

async function pageSetsFor(
  controlled: ControlledAskingType,
): Promise<PageSetType[]> {
  return pageSetsForThePageUnderTest({
    pages: await pagesToAnswerFromIn(controlled.pagesFolder),
    pageUnderTest: controlled.pageUnderTest,
    editedPage: controlled.editedPageHtml
      ? editedVersionOf(controlled.pageUnderTest, controlled.editedPageHtml)
      : undefined,
  });
}

async function pagesToAnswerFromIn(
  pagesFolder: string,
): Promise<PageGivenType[]> {
  const savedPages = await readSavedPages(pagesFolder);
  if (savedPages.length === 0)
    throw new Error(`No saved pages found in ${pagesFolder}`);
  return savedPages
    .map((page) => {
      const text = page.snapshot.readableText;
      if (text === undefined)
        throw new Error(
          `${page.url} was saved without its readable text. Save it again with the site command.`,
        );
      if (text === "")
        throw new Error(
          `${page.url} has no readable text, so the assistant would have nothing to answer from. Take it out of ${pagesFolder}.`,
        );
      return { url: page.url, title: page.audit.rawData.title, text };
    })
    .sort((pageA, pageB) => pageA.url.localeCompare(pageB.url));
}

function editedVersionOf(
  pageUrl: string,
  editedPageHtml: string,
): PageGivenType {
  const editedPage = extractPage(editedPageHtml, pageUrl);
  return { url: pageUrl, title: editedPage.title, text: editedPage.cleanText };
}

async function searchesSavedAsAQuestionFile(
  studyFolder: string,
  wave: string,
  answers: AnswerType[],
): Promise<string | null> {
  if (!answers.some((answer) => answer.searches.length > 0)) return null;
  return saveSearchesAsAQuestionFile(
    studyFolder,
    wave,
    searchesAsAQuestionFile(answers, wave),
  );
}
