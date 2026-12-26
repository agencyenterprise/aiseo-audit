import type { Command } from "commander";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import {
  ReportListsSchema,
  type ReportListsType,
} from "../../modules/answer-reports/schema.js";
import { reportOnWave } from "../../modules/waves/report.js";
import { waveReportAsText } from "../../modules/waves/text.js";
import { assertWritableOutputPath, writeOutputFile } from "../../utils/fs.js";
import { parsedWith } from "../../utils/validation.js";

const CompareOptionsSchema = z.object({
  wave: z.string().optional(),
  withWave: z.string().optional(),
  brand: z.string().optional(),
  site: z.string().optional(),
  lists: z.string().optional(),
  pages: z.string().optional(),
  citedPages: z.string().optional(),
  json: z.boolean().optional(),
  out: z.string().optional(),
});

export function addCompareCommand(
  program: Command,
  onExit: (code: number) => void,
): void {
  program
    .command("compare")
    .description(
      "Report on saved answers: the brand beside other names, cited sites, page coverage beside the answers, and one wave beside another",
    )
    .argument("<study-folder>", "Folder the ask command saved answers in")
    .option("--wave <name>", "Wave to report on; the default is the latest")
    .option(
      "--with-wave <name>",
      "Earlier wave to set beside it; the default is the one before it",
    )
    .option(
      "--brand <name>",
      "Brand to look for; the default is the wave's own",
    )
    .option(
      "--site <domain>",
      "The brand's site; the default is the wave's own",
    )
    .option(
      "--lists <path>",
      "JSON file with otherNames to look for and siteTypes to group cited sites by",
    )
    .option(
      "--pages <folder>",
      "Saved pages of the brand's site, to show page coverage beside the answers",
    )
    .option(
      "--cited-pages <folder>",
      "Saved pages the answers cited, to check them for the brand",
    )
    .option("--json", "Output as JSON")
    .option("--out <path>", "Write the report to a file")
    .action(async (studyFolder: string, rawOptions: unknown) => {
      onExit(await compareTheAnswers(studyFolder, rawOptions));
    });
}

async function compareTheAnswers(
  studyFolder: string,
  rawOptions: unknown,
): Promise<number> {
  const options = parsedWith(CompareOptionsSchema, rawOptions);
  if (options.out) await assertWritableOutputPath(options.out);
  const report = await reportOnWave({
    studyFolder,
    wave: options.wave,
    withWave: options.withWave,
    brand: options.brand,
    site: options.site,
    lists: options.lists ? await listsIn(options.lists) : undefined,
    pagesFolder: options.pages,
    citedPagesFolder: options.citedPages,
  });
  const rendered =
    options.json || options.out?.endsWith(".json")
      ? JSON.stringify(report, null, 2)
      : waveReportAsText(report);
  if (options.out) {
    await writeOutputFile(options.out, rendered);
    console.error(`Report written to ${options.out}`);
  } else console.log(rendered);
  return 0;
}

async function listsIn(path: string): Promise<ReportListsType> {
  return parsedWith(
    ReportListsSchema,
    JSON.parse(await readFile(path, "utf8")),
    `${path} must hold otherNames as a list of names and siteTypes as lists of domains by type.`,
  );
}
