import type { PlaceholderValuesType } from "./schema.js";

const PLACEHOLDER = /\{([a-z_][a-z0-9_]*)\}/gi;
const PAGE_COLUMN = "page";
const NOTE_LINE_START = "#";

export function questionsIn(questionsText: string): string[] {
  return questionsText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith(NOTE_LINE_START));
}

export function placeholderValuesIn(csvText: string): PlaceholderValuesType[] {
  const [columns, ...rows] = rowsOf(csvText);
  if (!columns) return [];
  return rows.map((cells) =>
    Object.fromEntries(
      columns.map((column, index) => [
        column.trim().toLowerCase(),
        (cells[index] ?? "").trim(),
      ]),
    ),
  );
}

export function questionsForPage(
  questions: string[],
  pageUrl: string,
  placeholderValues: PlaceholderValuesType[],
): string[] {
  const valuesForThisPage = placeholderValues.filter(
    (values) => !values[PAGE_COLUMN] || values[PAGE_COLUMN] === pageUrl,
  );
  return [
    ...new Set(
      questions.flatMap((question) =>
        placeholdersIn(question).length === 0
          ? [question]
          : filledIn(question, valuesForThisPage),
      ),
    ),
  ];
}

function filledIn(
  question: string,
  valuesForThisPage: PlaceholderValuesType[],
): string[] {
  return valuesForThisPage
    .filter((values) =>
      placeholdersIn(question).every((placeholder) => values[placeholder]),
    )
    .map((values) =>
      question.replace(
        PLACEHOLDER,
        (_, placeholder: string) => values[placeholder.toLowerCase()],
      ),
    );
}

function placeholdersIn(question: string): string[] {
  return [...question.matchAll(PLACEHOLDER)].map(([, placeholder]) =>
    placeholder.toLowerCase(),
  );
}

function rowsOf(csvText: string): string[][] {
  const rows: string[][] = [];
  let cells: string[] = [];
  let cell = "";
  let insideQuotes = false;
  const endCell = () => {
    cells.push(cell);
    cell = "";
  };
  const endRow = () => {
    endCell();
    if (cells.some((value) => value.trim())) rows.push(cells);
    cells = [];
  };
  for (let index = 0; index < csvText.length; index += 1) {
    const character = csvText[index];
    const isDoubledQuote = insideQuotes && csvText[index + 1] === '"';
    if (character === '"' && isDoubledQuote) {
      cell += '"';
      index += 1;
    } else if (character === '"') insideQuotes = !insideQuotes;
    else if (character === "," && !insideQuotes) endCell();
    else if (character === "\n" && !insideQuotes) endRow();
    else if (character !== "\r" || insideQuotes) cell += character;
  }
  endRow();
  return rows;
}
