export const CALLS_MADE_AT_ONCE = 3;

export const OPENAI_BASE_URL = "https://api.openai.com/v1";
export const OPENAI_KEY_NAME = "OPENAI_API_KEY";
export const OPENAI_WEB_SEARCH_TOOL_TYPE = "web_search";
export const OPENAI_EVERY_SOURCE_THE_MODEL_READ =
  "web_search_call.action.sources";
export const OPENAI_READABLE_SUMMARY_OF_THE_REASONING = { summary: "auto" };

export const ANTHROPIC_BASE_URL = "https://api.anthropic.com/v1";
export const ANTHROPIC_KEY_NAME = "ANTHROPIC_API_KEY";
export const ANTHROPIC_API_VERSION = "2026-10-21";
export const ANTHROPIC_WEB_SEARCH_TOOL_TYPE = "web_search_20260318";
export const ANTHROPIC_WEB_SEARCH_TOOL_NAME = "web_search";
export const ANTHROPIC_SEARCH_DIRECTLY_SO_ANSWERS_CARRY_CITATIONS = ["direct"];
export const ANTHROPIC_READABLE_SUMMARY_OF_THE_REASONING = {
  type: "adaptive",
  display: "summarized",
};
export const ANTHROPIC_LARGEST_ANSWER_IN_TOKENS = 16000;
export const ANTHROPIC_MOST_RESUMES_OF_A_PAUSED_SEARCH = 5;

export const HOW_TO_ANSWER_FROM_THE_PAGES =
  "Answer the question below using only the pages that follow it. Do not use anything else you know, and do not search the web. After each claim, give the address of the page it came from.";

export const REPLY_HAS_AN_UNEXPECTED_SHAPE =
  "The assistant's reply did not have the expected shape.";
