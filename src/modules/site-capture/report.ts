import type {
  SiteCaptureProgressType,
  SiteCaptureResultType,
} from "./schema.js";

export function siteCaptureAsText(result: SiteCaptureResultType): string {
  const lines = [
    `Saved ${result.pagesSavedInThisRun} pages into ${result.folder}. ${result.pagesAlreadySaved} were already saved.`,
  ];
  if (result.siteRefusedAt)
    lines.push(
      `The site refused the request at ${result.siteRefusedAt}. Run the same command again to continue.`,
    );
  if (result.pagesNotSaved.length > 0)
    lines.push(
      `${result.pagesNotSaved.length} pages could not be saved:`,
      ...result.pagesNotSaved.map(({ url, reason }) => `  ${url}: ${reason}`),
    );
  if (result.pagesLeftToSave > 0)
    lines.push(`${result.pagesLeftToSave} pages are left to save.`);
  lines.push(`Saved pages are listed in ${result.indexPath}`);
  return lines.join("\n");
}

export function pageSavedAsText({
  pagesSavedInThisRun,
  pagesToSaveInThisRun,
  page,
}: SiteCaptureProgressType): string {
  const { overallScore, rawData } = page.audit;
  return `Saved ${pagesSavedInThisRun}/${pagesToSaveInThisRun} ${page.url} (${overallScore}/100, ${rawData.wordCount.toLocaleString("en-US")} words)`;
}
