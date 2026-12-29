import {
  OPENAI_BASE_URL,
  OPENAI_EVERY_SOURCE_THE_MODEL_READ,
  OPENAI_KEY_NAME,
  OPENAI_READABLE_SUMMARY_OF_THE_REASONING,
  OPENAI_WEB_SEARCH_TOOL_TYPE,
} from "../constants.js";
import {
  OpenaiResponseSchema,
  type AskRequestType,
  type AssistantConnectionType,
  type AssistantReplyType,
  type OpenaiOutputItemType,
  type OpenaiResponseType,
  type OpenaiSearchActionType,
} from "../schema.js";
import {
  endpointAt,
  keyFrom,
  replyFromTheProvider,
} from "./provider-request.js";

export const openaiConnection: AssistantConnectionType = {
  provider: "openai",
  canSearchTheWeb: true,
  ask: askOpenai,
};

async function askOpenai(request: AskRequestType): Promise<AssistantReplyType> {
  const { assistant } = request;
  const response = await replyFromTheProvider(OpenaiResponseSchema, {
    url: endpointAt(assistant.baseUrl ?? OPENAI_BASE_URL, "responses"),
    headers: {
      Authorization: `Bearer ${keyFrom(assistant.keyName ?? OPENAI_KEY_NAME)}`,
    },
    body: requestBodyFor(request),
    signal: request.signal,
  });
  return {
    answer: answerTextIn(response)
      .map((part) => part.text ?? "")
      .join(""),
    modelReported: response.model ?? null,
    searches: searchActionsIn(response).flatMap(queriesIn),
    sourcesRead: searchActionsIn(response)
      .flatMap((action) => action.sources ?? [])
      .flatMap((source) =>
        source.url ? [{ url: source.url, title: source.title ?? null }] : [],
      ),
    citedUrls: answerTextIn(response)
      .flatMap((part) => part.annotations ?? [])
      .flatMap((annotation) =>
        annotation.type === "url_citation" && annotation.url
          ? [annotation.url]
          : [],
      ),
    reasoningSummary: outputItemsOfType(response, "reasoning")
      .flatMap((reasoning) => reasoning.summary ?? [])
      .map((summaryPart) => summaryPart.text)
      .filter(Boolean)
      .join("\n\n"),
  };
}

function requestBodyFor(request: AskRequestType) {
  const { assistant } = request;
  return {
    model: assistant.model,
    input: request.question,
    ...(request.webSearch && {
      tools: [webSearchToolFor(request)],
      include: [OPENAI_EVERY_SOURCE_THE_MODEL_READ],
    }),
    ...(assistant.reasoningSummary !== false && {
      reasoning: OPENAI_READABLE_SUMMARY_OF_THE_REASONING,
    }),
  };
}

function webSearchToolFor({ assistant, location }: AskRequestType) {
  return {
    type: assistant.webSearchToolType ?? OPENAI_WEB_SEARCH_TOOL_TYPE,
    ...(location && { user_location: { type: "approximate", ...location } }),
  };
}

function answerTextIn(response: OpenaiResponseType) {
  return outputItemsOfType(response, "message")
    .flatMap((message) => message.content ?? [])
    .filter((part) => part.type === "output_text");
}

function searchActionsIn(
  response: OpenaiResponseType,
): OpenaiSearchActionType[] {
  return outputItemsOfType(response, "web_search_call").flatMap((searchCall) =>
    searchCall.action ? [searchCall.action] : [],
  );
}

function outputItemsOfType(
  response: OpenaiResponseType,
  itemType: string,
): OpenaiOutputItemType[] {
  return response.output.filter((outputItem) => outputItem.type === itemType);
}

function queriesIn(searchAction: OpenaiSearchActionType): string[] {
  if (searchAction.queries) return searchAction.queries;
  return searchAction.query ? [searchAction.query] : [];
}
