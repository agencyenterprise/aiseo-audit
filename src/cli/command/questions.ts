import type { Command } from "commander";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { loadConfigWithPath } from "../../modules/config/service.js";
import {
  placeholderValuesIn,
  questionsIn,
} from "../../modules/question-bank/questions.js";
import { renderQuestionBankReport } from "../../modules/question-bank/report.js";
import type { QuestionBankReportFormatType } from "../../modules/question-bank/schema.js";
import { testQuestionBankOnPages } from "../../modules/question-bank/service.js";
import { assertWritableOutputPath, writeOutputFile } from "../../utils/fs.js";
import { parsedWith } from "../../utils/validation.js";
import { FetchFlagsSchema, UrlFlagSchema } from "./schema.js";

const QuestionsOptionsSchema = FetchFlagsSchema.extend({
  against: z.string().optional(),
  url: z.array(UrlFlagSchema).optional(),
  values: z.string().optional(),
  json: z.boolean().optional(),
  md: z.boolean().optional(),
  out: z.string().optional(),
}).refine((options) => !(options.json && options.md), {
  message: "Pass at most one of --json, --md",
});

type QuestionsOptionsType = z.infer<typeof QuestionsOptionsSchema>;

export function addQuestionsCommand(
  program: Command,
  onExit: (code: number) => void,
  signal: AbortSignal,
): void {
  program
    .command("questions")
    .description("Test a file of questions against saved or live pages")
    .argument("<questions-file>", "Text file with one question per line")
    .option("--against <folder>", "Folder of pages saved by the site command")
    .option(
      "--url <url>",
      "Live page to test; repeat for several pages",
      (url: string, urls: string[]) => [...urls, url],
      [],
    )
    .option(
      "--values <path>",
      "CSV file of placeholder values, with a header row and an optional page column",
    )
    .option("--json", "Output as JSON")
    .option("--md", "Output as Markdown")
    .option("--out <path>", "Write the report to a file")
    .option("--timeout <ms>", "Request timeout in milliseconds")
    .option("--user-agent <ua>", "Custom User-Agent string")
    .option("--config <path>", "Path to aiseo.config.json config file")
    .action(async (questionsFile: string, rawOptions: unknown) => {
      onExit(await testQuestions(questionsFile, rawOptions, signal));
    });
}

async function testQuestions(
  questionsFile: string,
  rawOptions: unknown,
  signal: AbortSignal,
): Promise<number> {
  const options = parsedWith(QuestionsOptionsSchema, rawOptions);
  if (options.out) await assertWritableOutputPath(options.out);
  const { config } = await loadConfigWithPath(options.config);
  const result = await testQuestionBankOnPages({
    questions: questionsIn(await readFile(questionsFile, "utf8")),
    savedPagesFolder: options.against,
    liveUrls: options.url,
    placeholderValues: options.values
      ? placeholderValuesIn(await readFile(options.values, "utf8"))
      : [],
    timeout: options.timeout ?? config.timeout,
    userAgent: options.userAgent ?? config.userAgent,
    signal,
  });
  const report = renderQuestionBankReport(result, formatFor(options));
  if (options.out) {
    await writeOutputFile(options.out, report);
    console.error(`Results written to ${options.out}`);
  } else console.log(report);
  return 0;
}

function formatFor(
  options: QuestionsOptionsType,
): QuestionBankReportFormatType {
  if (options.json || options.out?.endsWith(".json")) return "json";
  if (options.md || options.out?.endsWith(".md")) return "md";
  return "pretty";
}
