import {
  appendFile,
  mkdir,
  readFile,
  readdir,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { fileExists } from "../../utils/fs.js";
import { parsedWith } from "../../utils/validation.js";
import { AnswerSchema, type AnswerType } from "../answer-collection/schema.js";
import { WaveSettingsSchema, type WaveSettingsType } from "./schema.js";

const WAVES_FOLDER = "waves";
const ANSWERS_FILE = "answers.jsonl";
const SETTINGS_FILE = "wave.json";
const SEARCHES_FILE = "searches.txt";
const ENDING_OF_A_SETTLING_WAVE = "-settling";

export function waveNameFor(day: Date): string {
  return day.toISOString().slice(0, 10);
}

export function settlingWaveNameFor(day: Date): string {
  return `${waveNameFor(day)}${ENDING_OF_A_SETTLING_WAVE}`;
}

export async function listWavesToCompare(
  studyFolder: string,
): Promise<string[]> {
  return (await listWaves(studyFolder)).filter(
    (waveName) => !waveName.endsWith(ENDING_OF_A_SETTLING_WAVE),
  );
}

export async function saveSearchesAsAQuestionFile(
  studyFolder: string,
  waveName: string,
  questionFile: string,
): Promise<string> {
  const path = join(waveFolder(studyFolder, waveName), SEARCHES_FILE);
  await mkdir(waveFolder(studyFolder, waveName), { recursive: true });
  await writeFile(path, `${questionFile}\n`);
  return path;
}

export async function saveAnswerInWave(
  studyFolder: string,
  waveName: string,
  answer: AnswerType,
): Promise<void> {
  await mkdir(waveFolder(studyFolder, waveName), { recursive: true });
  await appendFile(
    answersPath(studyFolder, waveName),
    `${JSON.stringify(answer)}\n`,
  );
}

export async function readAnswersInWave(
  studyFolder: string,
  waveName: string,
): Promise<AnswerType[]> {
  const path = answersPath(studyFolder, waveName);
  if (!(await fileExists(path))) return [];
  const latestAnswerById = new Map<string, AnswerType>();
  const lines = (await readFile(path, "utf8")).split("\n");
  for (const [index, line] of lines.entries()) {
    if (!line.trim()) continue;
    const answer = parsedWith(
      AnswerSchema,
      jsonIn(line),
      `Line ${index + 1} of ${path} is not an answer saved by the ask command.`,
    );
    latestAnswerById.set(answer.id, answer);
  }
  return [...latestAnswerById.values()];
}

export async function saveWaveSettings(
  studyFolder: string,
  settings: WaveSettingsType,
): Promise<void> {
  await mkdir(waveFolder(studyFolder, settings.wave), { recursive: true });
  await writeFile(
    join(waveFolder(studyFolder, settings.wave), SETTINGS_FILE),
    `${JSON.stringify(settings, null, 2)}\n`,
  );
}

export async function readWaveSettings(
  studyFolder: string,
  waveName: string,
): Promise<WaveSettingsType | null> {
  const path = join(waveFolder(studyFolder, waveName), SETTINGS_FILE);
  if (!(await fileExists(path))) return null;
  return parsedWith(
    WaveSettingsSchema,
    jsonIn(await readFile(path, "utf8")),
    `${path} is not a wave record saved by the ask command.`,
  );
}

export async function listWaves(studyFolder: string): Promise<string[]> {
  const wavesFolder = join(studyFolder, WAVES_FOLDER);
  if (!(await fileExists(wavesFolder))) return [];
  const entries = await readdir(wavesFolder, { withFileTypes: true });
  return entries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();
}

export function answersPath(studyFolder: string, waveName: string): string {
  return join(waveFolder(studyFolder, waveName), ANSWERS_FILE);
}

function waveFolder(studyFolder: string, waveName: string): string {
  return join(studyFolder, WAVES_FOLDER, waveName);
}

function jsonIn(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}
