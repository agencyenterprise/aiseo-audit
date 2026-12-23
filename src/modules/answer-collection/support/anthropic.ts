import {
  ANTHROPIC_API_VERSION,
  ANTHROPIC_BASE_URL,
  ANTHROPIC_KEY_NAME,
  ANTHROPIC_LARGEST_ANSWER_IN_TOKENS,
  ANTHROPIC_MOST_RESUMES_OF_A_PAUSED_SEARCH,
  ANTHROPIC_READABLE_SUMMARY_OF_THE_REASONING,
  ANTHROPIC_SEARCH_DIRECTLY_SO_ANSWERS_CARRY_CITATIONS,
  ANTHROPIC_WEB_SEARCH_TOOL_NAME,
  ANTHROPIC_WEB_SEARCH_TOOL_TYPE,
} from "../constants.js";
import {
  AnthropicMessageSchema,
  AnthropicSearchResultSchema,
  type AnthropicContentBlockType,
  type AnthropicMessageType,
  type AnthropicSearchResultType,
  type AnthropicTurnType,
  type AskRequestType,
  type AssistantConnectionType,
  type AssistantReplyType,
} from "../schema.js";
import {
  endpointAt,
  keyFrom,
  replyFromTheProvider,
} from "./provider-request.js";

export const anthropicConnection: AssistantConnectionType = {
  provider: "anthropic",
  canSearchTheWeb: true,
  ask: askAnthropic,
};

async function askAnthropic(
  request: AskRequestType,
): Promise<AssistantReplyType> {
  const messages = await answerUntilFinished(request);
  const textBlocks = blocksOfType(messages, "text");
  return {
    answer: textBlocks.map((block) => block.text ?? "").join(""),
    modelReported: messages.at(-1)?.model ?? null,
    searches: blocksOfType(messages, "server_tool_use")
      .filter((toolUse) => toolUse.name === ANTHROPIC_WEB_SEARCH_TOOL_NAME)
      .flatMap((toolUse) =>
        toolUse.input?.query ? [toolUse.input.query] : [],
      ),
    sourcesRead: blocksOfType(messages, "web_search_tool_result")
      .flatMap(searchResultsIn)
      .map((result) => ({ url: result.url, title: result.title ?? null })),
    citedUrls: textBlocks
      .flatMap((block) => block.citations ?? [])
      .flatMap((citation) => (citation.url ? [citation.url] : [])),
    reasoningSummary: blocksOfType(messages, "thinking")
      .map((block) => block.thinking)
      .filter(Boolean)
      .join("\n\n"),
  };
}

async function answerUntilFinished(
  request: AskRequestType,
): Promise<AnthropicMessageType[]> {
  const conversation: AnthropicTurnType[] = [
    { role: "user", content: request.question },
  ];
  const messages: AnthropicMessageType[] = [];
  let containerId: string | undefined;
  for (
    let turn = 0;
    turn <= ANTHROPIC_MOST_RESUMES_OF_A_PAUSED_SEARCH;
    turn += 1
  ) {
    const message = await sendConversation(request, conversation, containerId);
    messages.push(message);
    if (message.stop_reason === "end_turn") return messages;
    if (message.stop_reason !== "pause_turn") break;
    containerId = message.container?.id ?? containerId;
    conversation.push({ role: "assistant", content: message.content });
  }
  throw new Error(`The assistant stopped with ${messages.at(-1)?.stop_reason}`);
}

function sendConversation(
  request: AskRequestType,
  conversation: AnthropicTurnType[],
  containerId: string | undefined,
): Promise<AnthropicMessageType> {
  const { assistant } = request;
  return replyFromTheProvider(AnthropicMessageSchema, {
    url: endpointAt(assistant.baseUrl ?? ANTHROPIC_BASE_URL, "messages"),
    headers: {
      "x-api-key": keyFrom(assistant.keyName ?? ANTHROPIC_KEY_NAME),
      "anthropic-version": assistant.apiVersion ?? ANTHROPIC_API_VERSION,
    },
    body: {
      model: assistant.model,
      max_tokens:
        assistant.maxOutputTokens ?? ANTHROPIC_LARGEST_ANSWER_IN_TOKENS,
      messages: conversation,
      ...(request.webSearch && { tools: [webSearchToolFor(request)] }),
      ...(assistant.reasoningSummary !== false && {
        thinking: ANTHROPIC_READABLE_SUMMARY_OF_THE_REASONING,
      }),
      ...(containerId && { container: containerId }),
    },
    signal: request.signal,
  });
}

function webSearchToolFor({ assistant, location }: AskRequestType) {
  return {
    type: assistant.webSearchToolType ?? ANTHROPIC_WEB_SEARCH_TOOL_TYPE,
    name: ANTHROPIC_WEB_SEARCH_TOOL_NAME,
    allowed_callers: ANTHROPIC_SEARCH_DIRECTLY_SO_ANSWERS_CARRY_CITATIONS,
    ...(location && { user_location: { type: "approximate", ...location } }),
  };
}

function blocksOfType(
  messages: AnthropicMessageType[],
  blockType: string,
): AnthropicContentBlockType[] {
  return messages
    .flatMap((message) => message.content)
    .filter((block) => block.type === blockType);
}

function searchResultsIn(
  searchResultBlock: AnthropicContentBlockType,
): AnthropicSearchResultType[] {
  if (!Array.isArray(searchResultBlock.content)) return [];
  return searchResultBlock.content.flatMap((item) => {
    const searchResult = AnthropicSearchResultSchema.safeParse(item);
    return searchResult.success ? [searchResult.data] : [];
  });
}
