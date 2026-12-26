import { z } from "zod";
import { CALLS_MADE_AT_ONCE } from "./constants.js";

export const AssistantSchema = z.object({
  provider: z.string().min(1),
  model: z.string().min(1),
  webSearch: z.boolean().optional(),
  reasoningSummary: z.boolean().optional(),
  baseUrl: z.string().optional(),
  keyName: z.string().optional(),
  apiVersion: z.string().optional(),
  webSearchToolType: z.string().optional(),
  maxOutputTokens: z.number().int().positive().optional(),
});

export const NamedAssistantSchema = z
  .string()
  .regex(
    /^[^:]+:.+$/,
    "Write the assistant as provider:model, for example openai:<model>",
  )
  .transform((providerAndModel) => {
    const separatorAt = providerAndModel.indexOf(":");
    return {
      provider: providerAndModel.slice(0, separatorAt),
      model: providerAndModel.slice(separatorAt + 1),
    };
  });

export const BuyerLocationSchema = z.object({
  city: z.string().optional(),
  region: z.string().optional(),
  country: z.string().optional(),
  timezone: z.string().optional(),
});

export const SourceReadSchema = z.object({
  url: z.string(),
  title: z.string().nullable(),
});

export const PageGivenSchema = z.object({
  url: z.string(),
  title: z.string(),
  text: z.string(),
});

export const PageSetSchema = z.object({
  name: z.string(),
  pages: z
    .array(PageGivenSchema)
    .min(1, "A page set needs at least one page to answer from"),
});

export const ControlledPagesSchema = z.object({
  pages: z.array(PageGivenSchema),
  pageUnderTest: z.string(),
  editedPage: PageGivenSchema.optional(),
});

export const WayOfAskingSchema = z.enum(["live", "controlled"]);

export const CollectedThroughSchema = z.enum(["api", "app"]);

export const AssistantReplySchema = z.object({
  answer: z.string(),
  modelReported: z.string().nullable(),
  searches: z.array(z.string()),
  sourcesRead: z
    .array(SourceReadSchema)
    .transform((sources) =>
      sources.filter(
        (source, index) =>
          sources.findIndex((other) => other.url === source.url) === index,
      ),
    ),
  citedUrls: z.array(z.string()).transform((urls) => [...new Set(urls)]),
  reasoningSummary: z.string(),
});

export const AnswerSchema = z.object({
  id: z.string(),
  question: z.string(),
  provider: z.string(),
  model: z.string(),
  modelReported: z.string().nullable(),
  wayOfAsking: WayOfAskingSchema,
  pageSet: z.string().nullable(),
  webSearch: z.boolean().nullable(),
  collectedThrough: CollectedThroughSchema,
  run: z.number().int().positive(),
  askedAt: z.string(),
  location: BuyerLocationSchema.optional(),
  status: z.enum(["answered", "failed"]),
  answer: z.string(),
  searches: z.array(z.string()),
  sourcesRead: z.array(SourceReadSchema),
  citedUrls: z.array(z.string()),
  reasoningSummary: z.string(),
  error: z.string().nullable(),
});

export const AnswerCollectionProgressSchema = z.object({
  answersCollectedInThisRun: z.number(),
  answersToCollectInThisRun: z.number(),
  answer: AnswerSchema,
});

export const AnswerCollectionResultSchema = z.object({
  answersAlreadyCollected: z.number(),
  answersCollectedInThisRun: z.number(),
  answersThatFailed: z.number(),
  answers: z.array(AnswerSchema),
});

export const CopiedAnswerSchema = z.object({
  question: z.string().min(1),
  provider: z.string().min(1),
  model: z.string().min(1),
  text: z.string().min(1),
  webSearch: z.boolean().nullable(),
  askedAt: z.string(),
  answersAlreadyInTheWave: z.array(AnswerSchema),
});

export const ProviderRequestSchema = z.object({
  url: z.string(),
  headers: z.record(z.string(), z.string()),
  body: z.unknown(),
  signal: z.instanceof(AbortSignal).optional(),
});

export const ProviderFailureSchema = z.object({
  error: z.object({ message: z.string().nullish() }).nullish(),
});

export const OpenaiSearchActionSchema = z.object({
  query: z.string().nullish(),
  queries: z.array(z.string()).nullish(),
  sources: z
    .array(z.object({ url: z.string().nullish(), title: z.string().nullish() }))
    .nullish(),
});

export const OpenaiOutputItemSchema = z.object({
  type: z.string(),
  content: z
    .array(
      z.object({
        type: z.string(),
        text: z.string().nullish(),
        annotations: z
          .array(z.object({ type: z.string(), url: z.string().nullish() }))
          .nullish(),
      }),
    )
    .nullish(),
  action: OpenaiSearchActionSchema.nullish(),
  summary: z.array(z.object({ text: z.string().nullish() })).nullish(),
});

export const OpenaiResponseSchema = z.object({
  model: z.string().nullish(),
  output: z.array(OpenaiOutputItemSchema),
});

export const AnthropicContentBlockSchema = z.looseObject({
  type: z.string(),
  text: z.string().nullish(),
  citations: z.array(z.looseObject({ url: z.string().nullish() })).nullish(),
  name: z.string().nullish(),
  input: z.looseObject({ query: z.string().nullish() }).nullish(),
  content: z.unknown().optional(),
  thinking: z.string().nullish(),
});

export const AnthropicTurnSchema = z.object({
  role: z.enum(["user", "assistant"]),
  content: z.unknown(),
});

export const AnthropicMessageSchema = z.object({
  model: z.string().nullish(),
  stop_reason: z.string().nullable(),
  content: z.array(AnthropicContentBlockSchema),
  container: z.object({ id: z.string().nullish() }).nullish(),
});

export const AnthropicSearchResultSchema = z.object({
  type: z.literal("web_search_result"),
  url: z.string(),
  title: z.string().nullish(),
});

export const ChatCompletionSchema = z.object({
  model: z.string().nullish(),
  choices: z
    .array(
      z.object({
        message: z.object({
          content: z.string().nullish(),
          annotations: z
            .array(
              z.object({
                type: z.string(),
                url_citation: z.object({ url: z.string().nullish() }).nullish(),
              }),
            )
            .nullish(),
        }),
      }),
    )
    .min(1),
});

export const AskRequestSchema = z.object({
  question: z.string(),
  assistant: AssistantSchema,
  webSearch: z.boolean(),
  location: BuyerLocationSchema.optional(),
  signal: z.instanceof(AbortSignal).optional(),
});

export const AssistantConnectionSchema = z.object({
  provider: z.string().min(1),
  canSearchTheWeb: z.boolean(),
  ask: z.custom<
    (request: z.infer<typeof AskRequestSchema>) => Promise<unknown>
  >((ask) => typeof ask === "function", "must be a function"),
});

export const AskSchema = z.object({
  id: z.string(),
  question: z.string(),
  assistant: AssistantSchema,
  wayOfAsking: WayOfAskingSchema,
  pageSet: PageSetSchema.nullable(),
  webSearch: z.boolean(),
  run: z.number(),
  location: BuyerLocationSchema.optional(),
});

export const AnswerCollectionOptionsSchema = z.object({
  questions: z.array(z.string()),
  assistants: z.array(AssistantSchema),
  repeats: z
    .number()
    .int("must be a whole number of 1 or more")
    .min(1, "must be a whole number of 1 or more"),
  askLive: z.boolean().default(true),
  pageSets: z.array(PageSetSchema).default([]),
  location: BuyerLocationSchema.optional(),
  answersAlreadyCollected: z.array(AnswerSchema).default([]),
  concurrency: z.number().int().positive().default(CALLS_MADE_AT_ONCE),
  signal: z.instanceof(AbortSignal).optional(),
  onAnswer: z
    .custom<
      (
        progress: z.infer<typeof AnswerCollectionProgressSchema>,
      ) => void | Promise<void>
    >()
    .optional(),
});

export type AssistantType = z.infer<typeof AssistantSchema>;
export type BuyerLocationType = z.infer<typeof BuyerLocationSchema>;
export type SourceReadType = z.infer<typeof SourceReadSchema>;
export type PageGivenType = z.infer<typeof PageGivenSchema>;
export type PageSetType = z.infer<typeof PageSetSchema>;
export type ControlledPagesType = z.infer<typeof ControlledPagesSchema>;
export type WayOfAskingType = z.infer<typeof WayOfAskingSchema>;
export type CollectedThroughType = z.infer<typeof CollectedThroughSchema>;
export type AssistantReplyType = z.infer<typeof AssistantReplySchema>;
export type ProviderRequestType = z.infer<typeof ProviderRequestSchema>;
export type AnswerType = z.infer<typeof AnswerSchema>;
export type AnswerCollectionProgressType = z.infer<
  typeof AnswerCollectionProgressSchema
>;
export type AnswerCollectionResultType = z.infer<
  typeof AnswerCollectionResultSchema
>;
export type CopiedAnswerType = z.infer<typeof CopiedAnswerSchema>;
export type OpenaiSearchActionType = z.infer<typeof OpenaiSearchActionSchema>;
export type OpenaiOutputItemType = z.infer<typeof OpenaiOutputItemSchema>;
export type OpenaiResponseType = z.infer<typeof OpenaiResponseSchema>;
export type AnthropicContentBlockType = z.infer<
  typeof AnthropicContentBlockSchema
>;
export type AnthropicTurnType = z.infer<typeof AnthropicTurnSchema>;
export type AnthropicMessageType = z.infer<typeof AnthropicMessageSchema>;
export type AnthropicSearchResultType = z.infer<
  typeof AnthropicSearchResultSchema
>;
export type AskRequestType = z.infer<typeof AskRequestSchema>;
export type AssistantConnectionType = z.infer<typeof AssistantConnectionSchema>;
export type AskType = z.infer<typeof AskSchema>;
export type AnswerCollectionOptionsType = z.input<
  typeof AnswerCollectionOptionsSchema
>;
export type AnswerCollectionSettingsType = z.infer<
  typeof AnswerCollectionOptionsSchema
>;
