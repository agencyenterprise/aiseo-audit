import { isValidUrl } from "../../utils/url.js";
import { parsedWith } from "../../utils/validation.js";
import { isOnTheBrandsSite } from "../answer-reports/brand.js";
import { addressesTheAnswersCited } from "../answer-reports/cited-pages.js";
import type { BrandType } from "../answer-reports/schema.js";
import { reportOnAnswers } from "../answer-reports/service.js";
import type { QuestionBankPageType } from "../question-bank/schema.js";
import { readSavedPages } from "../site-capture/saved-pages.js";
import { compareWaves } from "./comparison.js";
import {
  WaveReportOptionsSchema,
  type WaveReportOptionsType,
  type WaveReportRequestType,
  type WaveReportType,
} from "./schema.js";
import {
  listWavesToCompare,
  readAnswersInWave,
  readWaveSettings,
} from "./service.js";

export async function reportOnWave(
  whatToReportOn: WaveReportOptionsType,
): Promise<WaveReportType> {
  const options = parsedWith(WaveReportOptionsSchema, whatToReportOn);
  const { studyFolder } = options;
  const waves = await wavesToReportOn(options);
  const answers = await readAnswersInWave(studyFolder, waves.later);
  if (answers.length === 0)
    throw new Error(
      `No answers found in wave ${waves.later} of ${studyFolder}`,
    );
  const brand = await brandLookedFor(options, waves.later);
  const report = reportOnAnswers({
    wave: waves.later,
    answers,
    brand,
    lists: options.lists,
    pagesOfTheBrand: options.pagesFolder
      ? await pagesOfTheBrandIn(options.pagesFolder, brand)
      : undefined,
    citedPages: options.citedPagesFolder
      ? await readSavedPages(options.citedPagesFolder)
      : undefined,
  });
  if (!waves.earlier) return report;
  return {
    ...report,
    changes: compareWaves(
      {
        name: waves.earlier,
        answers: await readAnswersInWave(studyFolder, waves.earlier),
      },
      { name: waves.later, answers },
      brand,
    ),
  };
}

export async function addressesCitedInWave(
  studyFolder: string,
  waveNamed?: string,
): Promise<string[]> {
  const wave = waveNamed ?? (await listWavesToCompare(studyFolder)).at(-1);
  if (!wave)
    throw new Error(
      `No waves found in ${studyFolder}. Collect one with the ask command.`,
    );
  const citedPages = addressesTheAnswersCited(
    await readAnswersInWave(studyFolder, wave),
  ).filter(isValidUrl);
  if (citedPages.length === 0)
    throw new Error(
      `The answers in wave ${wave} of ${studyFolder} cited no pages.`,
    );
  return citedPages;
}

async function wavesToReportOn(options: WaveReportRequestType) {
  const waves = await listWavesToCompare(options.studyFolder);
  const later = options.wave ?? waves.at(-1);
  if (!later)
    throw new Error(
      `No waves found in ${options.studyFolder}. Collect one with the ask command.`,
    );
  const wavesBeforeIt = waves.filter((wave) => wave < later);
  return { later, earlier: options.withWave ?? wavesBeforeIt.at(-1) ?? null };
}

async function brandLookedFor(
  options: WaveReportRequestType,
  wave: string,
): Promise<BrandType> {
  const brandOfTheWave = (await readWaveSettings(options.studyFolder, wave))
    ?.brand;
  const name = options.brand ?? brandOfTheWave?.name;
  if (!name) throw new Error("Name the brand to look for.");
  return { name, site: options.site ?? brandOfTheWave?.site };
}

async function pagesOfTheBrandIn(
  pagesFolder: string,
  brand: BrandType,
): Promise<QuestionBankPageType[]> {
  const savedPages = await readSavedPages(pagesFolder);
  const pagesOfTheBrand = brand.site
    ? savedPages.filter((page) => isOnTheBrandsSite(page.url, brand))
    : savedPages;
  if (pagesOfTheBrand.length === 0)
    throw new Error(
      brand.site
        ? `No saved pages of ${brand.site} found in ${pagesFolder}`
        : `No saved pages found in ${pagesFolder}`,
    );
  return pagesOfTheBrand.map((page) => ({
    url: page.url,
    html: page.snapshot.fetchResult.html,
    capturedAt: page.capturedAt,
  }));
}
