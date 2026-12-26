import { createHash } from "node:crypto";
import { mkdir, readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileExists } from "../../utils/fs.js";
import { parsedWith } from "../../utils/validation.js";
import { SavedPageSchema, type SavedPageType } from "./schema.js";

const PAGES_FOLDER = "pages";
const INDEX_FILE = "saved-pages.csv";
const INDEX_COLUMNS = [
  "captured_at",
  "address",
  "title",
  "words",
  "score",
  "grade",
  "file",
];
const LONGEST_READABLE_FILE_NAME = 120;

export async function isPageSaved(
  folder: string,
  pageUrl: string,
): Promise<boolean> {
  return fileExists(savedPagePath(folder, pageUrl));
}

export async function savePage(
  folder: string,
  page: SavedPageType,
): Promise<void> {
  await mkdir(join(folder, PAGES_FOLDER), { recursive: true });
  await writeFile(savedPagePath(folder, page.url), JSON.stringify(page));
}

export async function readSavedPages(folder: string): Promise<SavedPageType[]> {
  const pagesFolder = join(folder, PAGES_FOLDER);
  if (!(await fileExists(pagesFolder))) return [];
  const fileNames = (await readdir(pagesFolder)).filter((fileName) =>
    fileName.endsWith(".json"),
  );
  const pages = await Promise.all(
    fileNames.map((fileName) => savedPageIn(join(pagesFolder, fileName))),
  );
  return pages.sort(byDateThenAddress);
}

async function savedPageIn(path: string): Promise<SavedPageType> {
  return parsedWith(
    SavedPageSchema,
    JSON.parse(await readFile(path, "utf8")),
    `${path} is not a page saved by the site command.`,
  );
}

export async function writeSavedPagesIndex(folder: string): Promise<string> {
  const indexPath = join(folder, INDEX_FILE);
  const rows = (await readSavedPages(folder)).map((page) =>
    [
      page.capturedAt,
      page.url,
      page.audit.rawData.title,
      page.audit.rawData.wordCount,
      page.audit.overallScore,
      page.audit.grade,
      savedPageFileName(page.url),
    ]
      .map(asCsvCell)
      .join(","),
  );
  await mkdir(folder, { recursive: true });
  await writeFile(
    indexPath,
    [INDEX_COLUMNS.join(","), ...rows].join("\n") + "\n",
  );
  return indexPath;
}

function savedPagePath(folder: string, pageUrl: string): string {
  return join(folder, PAGES_FOLDER, savedPageFileName(pageUrl));
}

function savedPageFileName(pageUrl: string): string {
  const { hostname, pathname } = new URL(pageUrl);
  const readableName = `${hostname}${pathname}`
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, LONGEST_READABLE_FILE_NAME);
  const uniqueSuffix = createHash("sha1")
    .update(pageUrl)
    .digest("hex")
    .slice(0, 8);
  return `${readableName}-${uniqueSuffix}.json`;
}

function byDateThenAddress(pageA: SavedPageType, pageB: SavedPageType): number {
  return (
    pageA.capturedAt.localeCompare(pageB.capturedAt) ||
    pageA.url.localeCompare(pageB.url)
  );
}

function asCsvCell(value: string | number): string {
  return `"${String(value).replaceAll('"', '""')}"`;
}
