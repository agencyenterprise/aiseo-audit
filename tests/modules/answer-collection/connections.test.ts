import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { anthropicConnection } from "../../../src/modules/answer-collection/support/anthropic.js";
import type { AssistantConnectionType } from "../../../src/modules/answer-collection/schema.js";
import {
  addConnection,
  connectionFor,
} from "../../../src/modules/answer-collection/connections.js";
import { chatCompletionsConnection } from "../../../src/modules/answer-collection/support/chat-completions.js";
import { openaiConnection } from "../../../src/modules/answer-collection/support/openai.js";

const question = "Who cleans offices in Dallas?";
const dallas = { city: "Dallas", region: "Texas", country: "US" };
const keysBeforeTheTest = { ...process.env };

function assistantsReply(...replies: unknown[]) {
  const fetch = vi.spyOn(globalThis, "fetch");
  for (const reply of replies)
    fetch.mockResolvedValueOnce(
      new Response(JSON.stringify(reply), { status: 200 }),
    );
  return fetch;
}

function bodySentIn(fetch: ReturnType<typeof assistantsReply>, call = 0) {
  return JSON.parse(fetch.mock.calls[call][1]!.body as string);
}

function headersSentIn(fetch: ReturnType<typeof assistantsReply>, call = 0) {
  return fetch.mock.calls[call][1]!.headers as Record<string, string>;
}

beforeEach(() => {
  process.env.OPENAI_API_KEY = "test-openai-key";
  process.env.ANTHROPIC_API_KEY = "test-anthropic-key";
  process.env.OTHER_API_KEY = "test-other-key";
});

afterEach(() => {
  vi.restoreAllMocks();
  process.env = { ...keysBeforeTheTest };
});

describe("the OpenAI connection", () => {
  const reply = {
    model: "gpt-test-2026-12-01",
    output: [
      { type: "reasoning", summary: [{ text: "I should look for reviews." }] },
      {
        type: "web_search_call",
        action: {
          queries: ["office cleaning Dallas reviews"],
          sources: [
            { url: "https://lists.example/dallas", title: "Best cleaners" },
            { url: "https://acme.example/", title: "Acme" },
          ],
        },
      },
      {
        type: "message",
        content: [
          {
            type: "output_text",
            text: "Acme is a strong choice.",
            annotations: [
              { type: "url_citation", url: "https://acme.example/" },
            ],
          },
        ],
      },
    ],
  };

  it("returns the answer with its searches, sources, citations and exact model", async () => {
    assistantsReply(reply);
    expect(
      await openaiConnection.ask({
        question,
        assistant: { provider: "openai", model: "gpt-test" },
        webSearch: true,
      }),
    ).toEqual({
      answer: "Acme is a strong choice.",
      modelReported: "gpt-test-2026-12-01",
      searches: ["office cleaning Dallas reviews"],
      sourcesRead: [
        { url: "https://lists.example/dallas", title: "Best cleaners" },
        { url: "https://acme.example/", title: "Acme" },
      ],
      citedUrls: ["https://acme.example/"],
      reasoningSummary: "I should look for reviews.",
    });
  });

  it("asks with web search for a buyer in a place", async () => {
    const fetch = assistantsReply(reply);
    await openaiConnection.ask({
      question,
      assistant: { provider: "openai", model: "gpt-test" },
      webSearch: true,
      location: dallas,
    });
    expect(headersSentIn(fetch).Authorization).toBe("Bearer test-openai-key");
    expect(bodySentIn(fetch)).toMatchObject({
      model: "gpt-test",
      input: question,
      tools: [
        {
          type: "web_search",
          user_location: { type: "approximate", ...dallas },
        },
      ],
      include: ["web_search_call.action.sources"],
    });
  });

  it("uses the address and tool version the assistant sets", async () => {
    const fetch = assistantsReply(reply);
    await openaiConnection.ask({
      question,
      assistant: {
        provider: "openai",
        model: "gpt-test",
        baseUrl: "https://proxy.example/openai/v1/",
        webSearchToolType: "web_search_next",
      },
      webSearch: true,
    });
    expect(fetch.mock.calls[0][0]).toBe(
      "https://proxy.example/openai/v1/responses",
    );
    expect(bodySentIn(fetch)).toMatchObject({
      tools: [{ type: "web_search_next" }],
    });
  });

  it("asks at its own address and sends no answer limit", async () => {
    const fetch = assistantsReply(reply);
    await openaiConnection.ask({
      question,
      assistant: {
        provider: "openai",
        model: "gpt-test",
        maxOutputTokens: 900,
      },
      webSearch: true,
    });
    expect(fetch.mock.calls[0][0]).toBe("https://api.openai.com/v1/responses");
    expect(bodySentIn(fetch).max_output_tokens).toBeUndefined();
  });

  it("asks without web search when told to", async () => {
    const fetch = assistantsReply(reply);
    await openaiConnection.ask({
      question,
      assistant: { provider: "openai", model: "gpt-test" },
      webSearch: false,
    });
    expect(bodySentIn(fetch).tools).toBeUndefined();
  });

  it("says which key is missing", async () => {
    delete process.env.OPENAI_API_KEY;
    await expect(
      openaiConnection.ask({
        question,
        assistant: { provider: "openai", model: "gpt-test" },
        webSearch: true,
      }),
    ).rejects.toThrow("OPENAI_API_KEY is missing");
  });

  it("refuses a reply that does not have the expected shape", async () => {
    assistantsReply({ model: "gpt-test", output: "not a list of items" });
    await expect(
      openaiConnection.ask({
        question,
        assistant: { provider: "openai", model: "gpt-test" },
        webSearch: true,
      }),
    ).rejects.toThrow(
      /^The assistant's reply did not have the expected shape\. output:/,
    );
  });

  it("reports the error the assistant returned", async () => {
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ error: { message: "Model not found" } }), {
        status: 404,
      }),
    );
    await expect(
      openaiConnection.ask({
        question,
        assistant: { provider: "openai", model: "missing-model" },
        webSearch: true,
      }),
    ).rejects.toThrow("HTTP 404: Model not found");
  });
});

describe("the Anthropic connection", () => {
  const pausedWhileSearching = {
    model: "claude-test-1",
    stop_reason: "pause_turn",
    container: { id: "container-1" },
    content: [
      {
        type: "server_tool_use",
        name: "web_search",
        input: { query: "office cleaning Dallas" },
      },
    ],
  };
  const finished = {
    model: "claude-test-1",
    stop_reason: "end_turn",
    content: [
      {
        type: "web_search_tool_result",
        content: [
          {
            type: "web_search_result",
            url: "https://lists.example/dallas",
            title: "Best cleaners",
          },
        ],
      },
      { type: "thinking", thinking: "The list names Acme first." },
      {
        type: "text",
        text: "Acme is named most often.",
        citations: [{ url: "https://lists.example/dallas" }],
      },
    ],
  };

  it("continues a paused search and returns the answer with its evidence", async () => {
    const fetch = assistantsReply(pausedWhileSearching, finished);
    expect(
      await anthropicConnection.ask({
        question,
        assistant: { provider: "anthropic", model: "claude-test" },
        webSearch: true,
        location: dallas,
      }),
    ).toEqual({
      answer: "Acme is named most often.",
      modelReported: "claude-test-1",
      searches: ["office cleaning Dallas"],
      sourcesRead: [
        { url: "https://lists.example/dallas", title: "Best cleaners" },
      ],
      citedUrls: ["https://lists.example/dallas"],
      reasoningSummary: "The list names Acme first.",
    });
    expect(headersSentIn(fetch)["x-api-key"]).toBe("test-anthropic-key");
    expect(bodySentIn(fetch).tools[0]).toMatchObject({
      name: "web_search",
      user_location: { type: "approximate", ...dallas },
    });
    expect(bodySentIn(fetch, 1).container).toBe("container-1");
    expect(bodySentIn(fetch, 1).messages).toHaveLength(2);
  });

  it("uses its defaults for the address, API version, tool version and answer limit", async () => {
    const fetch = assistantsReply(finished);
    await anthropicConnection.ask({
      question,
      assistant: { provider: "anthropic", model: "claude-test" },
      webSearch: true,
    });
    expect(fetch.mock.calls[0][0]).toBe(
      "https://api.anthropic.com/v1/messages",
    );
    expect(headersSentIn(fetch)["anthropic-version"]).toBe("2026-10-21");
    expect(bodySentIn(fetch)).toMatchObject({
      max_tokens: 16000,
      tools: [{ type: "web_search_20260318", name: "web_search" }],
    });
  });

  it("uses the address, API version, tool version and answer limit the assistant sets", async () => {
    const fetch = assistantsReply(finished);
    await anthropicConnection.ask({
      question,
      assistant: {
        provider: "anthropic",
        model: "claude-test",
        baseUrl: "https://proxy.example/anthropic/v1",
        apiVersion: "2027-01-01",
        webSearchToolType: "web_search_next",
        maxOutputTokens: 4000,
      },
      webSearch: true,
    });
    expect(fetch.mock.calls[0][0]).toBe(
      "https://proxy.example/anthropic/v1/messages",
    );
    expect(headersSentIn(fetch)["anthropic-version"]).toBe("2027-01-01");
    expect(bodySentIn(fetch)).toMatchObject({
      max_tokens: 4000,
      tools: [{ type: "web_search_next", name: "web_search" }],
    });
  });

  it("refuses an answer the assistant did not finish", async () => {
    assistantsReply({ ...finished, stop_reason: "max_tokens" });
    await expect(
      anthropicConnection.ask({
        question,
        assistant: { provider: "anthropic", model: "claude-test" },
        webSearch: true,
      }),
    ).rejects.toThrow("The assistant stopped with max_tokens");
  });
});

describe("the connection for any endpoint that speaks chat completions", () => {
  const completion = {
    model: "other-model-v2",
    choices: [
      {
        message: {
          content: "Acme and Bolt both clean offices.",
          annotations: [
            {
              type: "url_citation",
              url_citation: { url: "https://bolt.example/" },
            },
          ],
        },
      },
    ],
  };

  it("asks the endpoint the user names with the key the user names", async () => {
    const fetch = assistantsReply(completion);
    const reply = await chatCompletionsConnection.ask({
      question,
      assistant: {
        provider: "chat-completions",
        model: "other-model",
        baseUrl: "https://models.example/v1/",
        keyName: "OTHER_API_KEY",
      },
      webSearch: false,
    });
    expect(fetch.mock.calls[0][0]).toBe(
      "https://models.example/v1/chat/completions",
    );
    expect(headersSentIn(fetch).Authorization).toBe("Bearer test-other-key");
    expect(reply.answer).toBe("Acme and Bolt both clean offices.");
    expect(reply.modelReported).toBe("other-model-v2");
    expect(reply.citedUrls).toEqual(["https://bolt.example/"]);
    expect(reply.searches).toEqual([]);
  });

  it("sends no key and no answer limit", async () => {
    const fetch = assistantsReply(completion);
    await chatCompletionsConnection.ask({
      question,
      assistant: {
        provider: "chat-completions",
        model: "other-model",
        baseUrl: "https://models.example/v1",
        maxOutputTokens: 700,
      },
      webSearch: false,
    });
    expect(bodySentIn(fetch).max_tokens).toBeUndefined();
    expect(headersSentIn(fetch).Authorization).toBeUndefined();
  });

  it("needs the address of the endpoint", async () => {
    await expect(
      chatCompletionsConnection.ask({
        question,
        assistant: { provider: "chat-completions", model: "other-model" },
        webSearch: false,
      }),
    ).rejects.toThrow("needs a baseUrl");
  });
});

describe("adding a connection", () => {
  it("refuses one that has no ask function", () => {
    expect(() =>
      addConnection({
        provider: "broken",
        canSearchTheWeb: false,
      } as AssistantConnectionType),
    ).toThrow(
      "A connection needs a provider name, canSearchTheWeb and an ask function. ask: must be a function",
    );
  });
});

describe("finding a connection", () => {
  it("names the known providers when asked for an unknown one", () => {
    expect(() =>
      connectionFor({ provider: "unknown", model: "model" }),
    ).toThrow(
      'No connection for provider "unknown". Known providers: openai, anthropic, chat-completions.',
    );
  });
});
