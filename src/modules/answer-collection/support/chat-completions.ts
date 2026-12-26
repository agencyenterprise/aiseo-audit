import {
  ChatCompletionSchema,
  type AskRequestType,
  type AssistantConnectionType,
  type AssistantReplyType,
} from "../schema.js";
import {
  endpointAt,
  keyFrom,
  replyFromTheProvider,
} from "./provider-request.js";

export const chatCompletionsConnection: AssistantConnectionType = {
  provider: "chat-completions",
  canSearchTheWeb: false,
  ask: askAChatCompletionsEndpoint,
};

async function askAChatCompletionsEndpoint(
  request: AskRequestType,
): Promise<AssistantReplyType> {
  const { assistant } = request;
  if (!assistant.baseUrl)
    throw new Error(
      `The assistant ${assistant.model} needs a baseUrl, such as https://openrouter.ai/api/v1`,
    );
  const completion = await replyFromTheProvider(ChatCompletionSchema, {
    url: endpointAt(assistant.baseUrl, "chat/completions"),
    headers: assistant.keyName
      ? { Authorization: `Bearer ${keyFrom(assistant.keyName)}` }
      : {},
    body: {
      model: assistant.model,
      messages: [{ role: "user", content: request.question }],
    },
    signal: request.signal,
  });
  const answerMessage = completion.choices[0].message;
  return {
    answer: answerMessage.content ?? "",
    modelReported: completion.model ?? null,
    searches: [],
    sourcesRead: [],
    citedUrls: (answerMessage.annotations ?? []).flatMap((annotation) =>
      annotation.type === "url_citation" && annotation.url_citation?.url
        ? [annotation.url_citation.url]
        : [],
    ),
    reasoningSummary: "",
  };
}
