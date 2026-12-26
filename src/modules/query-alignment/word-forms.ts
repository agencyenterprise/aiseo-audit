const IRREGULAR_SINGULARS_AND_PLURALS = [
  ["foot", "feet"],
  ["child", "children"],
  ["person", "people"],
  ["man", "men"],
  ["woman", "women"],
  ["tooth", "teeth"],
  ["mouse", "mice"],
];
const IRREGULAR_HOW_OFTEN_WORDS = [["day", "daily"]];
const ENDS_IN_A_SOUND_THAT_TAKES_ES = /(s|x|z|ch|sh)$/;
const ENDS_IN_A_CONSONANT_AND_Y = /[^aeiou]y$/;
const SHORTEST_WORD_THAT_CAN_LOSE_LY = 5;

export function wordFormsOf(term: string): string[] {
  return [
    ...new Set([
      term,
      ...singularAndPluralFormsOf(term),
      ...howOftenFormsOf(term),
    ]),
  ];
}

export function neighbouringWordsJoined(text: string): Set<string> {
  const words = wordsOf(text);
  return new Set(
    words.slice(0, -1).map((word, index) => word + words[index + 1]),
  );
}

export function wordsOf(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .split(" ")
    .filter(Boolean);
}

function singularAndPluralFormsOf(term: string): string[] {
  return [
    ...partnersOf(term, IRREGULAR_SINGULARS_AND_PLURALS),
    pluralOf(term),
    ...singularsOf(term),
  ];
}

function howOftenFormsOf(term: string): string[] {
  const withoutLy =
    term.endsWith("ly") && term.length >= SHORTEST_WORD_THAT_CAN_LOSE_LY
      ? [term.slice(0, -2)]
      : [];
  return [
    ...partnersOf(term, IRREGULAR_HOW_OFTEN_WORDS),
    `${term}ly`,
    ...withoutLy,
  ];
}

function partnersOf(term: string, pairs: string[][]): string[] {
  return pairs
    .filter((pair) => pair.includes(term))
    .flatMap((pair) => pair.filter((word) => word !== term));
}

function pluralOf(term: string): string {
  if (ENDS_IN_A_CONSONANT_AND_Y.test(term)) return `${term.slice(0, -1)}ies`;
  if (ENDS_IN_A_SOUND_THAT_TAKES_ES.test(term)) return `${term}es`;
  return `${term}s`;
}

function singularsOf(term: string): string[] {
  if (term.endsWith("ies") && term.length > 4) return [`${term.slice(0, -3)}y`];
  if (/(s|x|z|ch|sh)es$/.test(term)) return [term.slice(0, -2)];
  if (/[^s]s$/.test(term)) return [term.slice(0, -1)];
  return [];
}
