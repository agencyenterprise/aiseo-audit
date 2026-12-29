import type { Command } from "commander";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { NamedAssistantSchema } from "../../modules/answer-collection/schema.js";
import { recordCopiedAnswer } from "../../modules/waves/record.js";
import { recordedAnswerAsText } from "../../modules/waves/text.js";
import { parsedWith } from "../../utils/validation.js";

const RecordOptionsSchema = z.object({
  question: z.string().min(1),
  assistant: NamedAssistantSchema,
  into: z.string(),
  wave: z.string().optional(),
  askedAt: z
    .string()
    .refine(isATime, "Write the time like 2026-12-16T14:30")
    .transform((time) => new Date(time).toISOString())
    .optional(),
  webSearch: z
    .enum(["on", "off"])
    .transform((webSearch) => webSearch === "on")
    .optional(),
});

export function addRecordCommand(
  program: Command,
  onExit: (code: number) => void,
): void {
  program
    .command("record")
    .description(
      "Store an answer copied from an assistant's app beside the answers collected through the API",
    )
    .argument("<answer-file>", "Text file holding the copied answer")
    .requiredOption("--question <question>", "The question that was asked")
    .requiredOption(
      "--assistant <provider:model>",
      "The app and the model it showed, such as chatgpt:<model>",
    )
    .requiredOption("--into <folder>", "Folder the answers are saved in")
    .option(
      "--wave <name>",
      "Name of the collection it belongs to; the default is today's date",
    )
    .option("--asked-at <time>", "When it was asked; the default is now")
    .option(
      "--web-search <on|off>",
      "Whether the app searched the web, when you know",
    )
    .action(async (answerFile: string, rawOptions: unknown) => {
      onExit(await recordTheCopiedAnswer(answerFile, rawOptions));
    });
}

async function recordTheCopiedAnswer(
  answerFile: string,
  rawOptions: unknown,
): Promise<number> {
  const options = parsedWith(RecordOptionsSchema, rawOptions);
  const text = (await readFile(answerFile, "utf8")).trim();
  if (!text) throw new Error(`No answer found in ${answerFile}`);
  const recorded = await recordCopiedAnswer({
    studyFolder: options.into,
    wave: options.wave,
    question: options.question,
    provider: options.assistant.provider,
    model: options.assistant.model,
    text,
    webSearch: options.webSearch,
    askedAt: options.askedAt,
  });
  console.log(recordedAnswerAsText(recorded));
  return 0;
}

function isATime(time: string): boolean {
  return !Number.isNaN(new Date(time).getTime());
}
