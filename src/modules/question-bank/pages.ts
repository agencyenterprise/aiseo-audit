import { fetchUrl } from "../fetcher/service.js";
import { readSavedPages } from "../site-capture/saved-pages.js";
import type {
  QuestionBankOnPagesRequestType,
  QuestionBankPageType,
} from "./schema.js";

export async function pagesToTest(
  options: QuestionBankOnPagesRequestType,
): Promise<QuestionBankPageType[]> {
  return [
    ...(options.savedPagesFolder
      ? await pagesSavedIn(options.savedPagesFolder)
      : []),
    ...(await livePagesAt(options)),
  ];
}

async function pagesSavedIn(folder: string): Promise<QuestionBankPageType[]> {
  return (await readSavedPages(folder)).map((page) => ({
    url: page.url,
    html: page.snapshot.fetchResult.html,
    capturedAt: page.capturedAt,
  }));
}

async function livePagesAt(
  options: QuestionBankOnPagesRequestType,
): Promise<QuestionBankPageType[]> {
  const livePages: QuestionBankPageType[] = [];
  for (const url of options.liveUrls) {
    const fetched = await fetchUrl({
      url,
      timeout: options.timeout,
      userAgent: options.userAgent,
      signal: options.signal,
    });
    livePages.push({
      url,
      html: fetched.html,
      capturedAt: new Date().toISOString(),
    });
  }
  return livePages;
}
