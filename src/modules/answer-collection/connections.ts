import { parsedWith } from "../../utils/validation.js";
import {
  AssistantConnectionSchema,
  type AssistantConnectionType,
  type AssistantType,
} from "./schema.js";
import { anthropicConnection } from "./support/anthropic.js";
import { chatCompletionsConnection } from "./support/chat-completions.js";
import { openaiConnection } from "./support/openai.js";

const connectionByProvider = new Map<string, AssistantConnectionType>(
  [openaiConnection, anthropicConnection, chatCompletionsConnection].map(
    (connection) => [connection.provider, connection],
  ),
);

export function addConnection(connection: AssistantConnectionType): void {
  const checked = parsedWith(
    AssistantConnectionSchema,
    connection,
    "A connection needs a provider name, canSearchTheWeb and an ask function.",
  );
  connectionByProvider.set(checked.provider, checked);
}

export function connectionFor(
  assistant: AssistantType,
): AssistantConnectionType {
  const connection = connectionByProvider.get(assistant.provider);
  if (!connection)
    throw new Error(
      `No connection for provider "${assistant.provider}". Known providers: ${[...connectionByProvider.keys()].join(", ")}.`,
    );
  return connection;
}
