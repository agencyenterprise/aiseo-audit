import type { Command } from "commander";
import { readFile } from "node:fs/promises";
import { z } from "zod";
import {
  AssistantSchema,
  NamedAssistantSchema,
  type AssistantType,
  type BuyerLocationType,
} from "../../modules/answer-collection/schema.js";
import { questionsIn } from "../../modules/question-bank/questions.js";
import { collectWave } from "../../modules/waves/collect.js";
import type { ControlledAskingType } from "../../modules/waves/schema.js";
import {
  answerCollectedAsText,
  pageSetReadyAsText,
  waveCollectionAsText,
} from "../../modules/waves/text.js";
import { parsedWith } from "../../utils/validation.js";
import { CountFlagSchema } from "./schema.js";

const EVERY_ANSWER_WAS_COLLECTED_EXIT_CODE = 0;
const SOME_ANSWERS_FAILED_EXIT_CODE = 1;
const AskOptionsSchema = z
  .object({
    assistant: z.array(NamedAssistantSchema).optional(),
    assistants: z.string().optional(),
    repeat: CountFlagSchema.optional(),
    settle: z.boolean().optional(),
    brand: z.string().min(1),
    site: z.string().optional(),
    into: z.string(),
    wave: z.string().optional(),
    way: z.enum(["live", "controlled", "both"]),
    pages: z.string().optional(),
    page: z.string().optional(),
    editedPage: z.string().optional(),
    city: z.string().optional(),
    region: z.string().optional(),
    country: z.string().optional(),
    timezone: z.string().optional(),
    webSearch: z.boolean().optional(),
    concurrency: CountFlagSchema.optional(),
    envFile: z.string().optional(),
    json: z.boolean().optional(),
  })
  .refine((options) => options.assistant?.length || options.assistants, {
    message:
      "Name at least one assistant with --assistant <provider:model> or --assistants <path>",
  })
  .refine((options) => options.repeat || options.settle, {
    message: "Say how many times each question is asked with --repeat <count>",
  })
  .refine((options) => !options.settle || options.way === "live", {
    message: "--settle asks live. Run it without --way",
  })
  .refine(
    (options) =>
      options.way !== "live" ||
      !(options.pages || options.page || options.editedPage),
    {
      message:
        "--pages, --page and --edited-page belong to controlled asking. Add --way controlled or --way both",
    },
  )
  .refine(
    (options) => options.way === "live" || (options.pages && options.page),
    { message: "Controlled asking needs --pages <folder> and --page <url>" },
  );

type AskOptionsType = z.infer<typeof AskOptionsSchema>;

export function addAskCommand(
  program: Command,
  onExit: (code: number) => void,
  signal: AbortSignal,
): void {
  program
    .command("ask")
    .description(
      "Send a file of questions to AI assistants and save every answer",
    )
    .argument("<questions-file>", "Text file with one question per line")
    .option(
      "--assistant <provider:model>",
      "Assistant to ask, such as openai:<model>; repeat for several",
      (assistant: string, assistants: string[]) => [...assistants, assistant],
      [],
    )
    .option(
      "--assistants <path>",
      "JSON file listing assistants, for endpoints that need a baseUrl or keyName",
    )
    .option("--repeat <count>", "Times each question is asked")
    .option(
      "--settle",
      "Ask only the first question, 100 times unless --repeat says otherwise, and show the rate as runs were added",
    )
    .requiredOption("--brand <name>", "Brand to look for in the answers")
    .option(
      "--site <domain>",
      "The brand's site, to count answers that cite it",
    )
    .requiredOption("--into <folder>", "Folder the answers are saved in")
    .option(
      "--wave <name>",
      "Name of this collection; the default is today's date",
    )
    .option("--way <way>", "How to ask: live, controlled or both", "live")
    .option(
      "--pages <folder>",
      "Controlled asking: folder of saved pages the assistant answers from",
    )
    .option(
      "--page <url>",
      "Controlled asking: the saved page under test, asked with and without it",
    )
    .option(
      "--edited-page <path>",
      "Controlled asking: HTML file of the edited page, asked in place of the saved one",
    )
    .option("--city <city>", "City of the buyer asking")
    .option("--region <region>", "State or region of the buyer asking")
    .option("--country <code>", "Two-letter country of the buyer asking")
    .option("--timezone <zone>", "Time zone of the buyer asking")
    .option("--no-web-search", "Ask live without web search")
    .option("--concurrency <count>", "Calls made at once; the default is 3")
    .option("--env-file <path>", "File that holds the assistants' keys")
    .option("--json", "Output the summary as JSON")
    .action(async (questionsFile: string, rawOptions: unknown) => {
      onExit(await askTheAssistants(questionsFile, rawOptions, signal));
    });
}

async function askTheAssistants(
  questionsFile: string,
  rawOptions: unknown,
  signal: AbortSignal,
): Promise<number> {
  const options = parsedWith(AskOptionsSchema, rawOptions);
  if (options.envFile) process.loadEnvFile(options.envFile);
  const brand = { name: options.brand, site: options.site };
  const collection = await collectWave({
    studyFolder: options.into,
    wave: options.wave,
    brand,
    questions: questionsIn(await readFile(questionsFile, "utf8")),
    assistants: await assistantsNamedIn(options),
    repeats: options.repeat,
    settle: options.settle,
    askLive: options.way !== "controlled",
    controlled: await controlledAskingIn(options),
    location: buyerLocationIn(options),
    concurrency: options.concurrency,
    signal,
    onPageSetReady: (pageSet) => console.error(pageSetReadyAsText(pageSet)),
    onAnswer: (progress) =>
      console.error(answerCollectedAsText(progress, brand)),
  });
  console.log(
    options.json
      ? JSON.stringify(collection, null, 2)
      : waveCollectionAsText(collection, brand),
  );
  return collection.answersThatFailed === 0
    ? EVERY_ANSWER_WAS_COLLECTED_EXIT_CODE
    : SOME_ANSWERS_FAILED_EXIT_CODE;
}

async function assistantsNamedIn(
  options: AskOptionsType,
): Promise<AssistantType[]> {
  const assistants = [
    ...(options.assistant ?? []),
    ...(options.assistants ? await assistantsListedIn(options.assistants) : []),
  ];
  return options.webSearch === false
    ? assistants.map((assistant) => ({ ...assistant, webSearch: false }))
    : assistants;
}

async function assistantsListedIn(path: string): Promise<AssistantType[]> {
  return parsedWith(
    z.array(AssistantSchema).min(1),
    JSON.parse(await readFile(path, "utf8")),
    `${path} must hold a list of assistants, each with a provider and a model.`,
  );
}

async function controlledAskingIn(
  options: AskOptionsType,
): Promise<ControlledAskingType | undefined> {
  if (!options.pages || !options.page) return undefined;
  return {
    pagesFolder: options.pages,
    pageUnderTest: options.page,
    editedPageHtml: options.editedPage
      ? await readFile(options.editedPage, "utf8")
      : undefined,
  };
}

function buyerLocationIn({
  city,
  region,
  country,
  timezone,
}: AskOptionsType): BuyerLocationType | undefined {
  return city || region || country || timezone
    ? { city, region, country, timezone }
    : undefined;
}
