import type { z } from "zod";
import { parsedWith } from "../../../utils/validation.js";
import { REPLY_HAS_AN_UNEXPECTED_SHAPE } from "../constants.js";
import { ProviderFailureSchema, type ProviderRequestType } from "../schema.js";

export function keyFrom(environmentVariableName: string): string {
  const key = process.env[environmentVariableName];
  if (!key)
    throw new Error(
      `${environmentVariableName} is missing. Set it in your environment, or pass --env-file with a file that holds it.`,
    );
  return key;
}

export function endpointAt(baseUrl: string, path: string): string {
  return `${baseUrl.replace(/\/+$/, "")}/${path}`;
}

export async function replyFromTheProvider<Shape>(
  shape: z.ZodType<Shape>,
  request: ProviderRequestType,
): Promise<Shape> {
  const response = await fetch(request.url, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...request.headers },
    body: JSON.stringify(request.body),
    signal: request.signal,
  });
  const responseText = await response.text();
  if (!response.ok)
    throw new Error(
      `HTTP ${response.status}: ${failureMessageIn(responseText)}`,
    );
  const responseBody: unknown = JSON.parse(responseText);
  const failure = failureIn(responseBody);
  if (failure)
    throw new Error(failure.message ?? "The assistant returned an error");
  return parsedWith(shape, responseBody, REPLY_HAS_AN_UNEXPECTED_SHAPE);
}

function failureMessageIn(responseText: string): string {
  try {
    return failureIn(JSON.parse(responseText))?.message ?? responseText;
  } catch {
    return responseText;
  }
}

function failureIn(responseBody: unknown) {
  const failure = ProviderFailureSchema.safeParse(responseBody);
  return failure.success ? (failure.data.error ?? null) : null;
}
