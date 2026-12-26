import { z } from "zod";
import { isValidUrl, normalizeUrl } from "../../utils/url.js";

export const CountFlagSchema = z.coerce.number().int().positive();

export const UrlFlagSchema = z
  .string()
  .refine(isValidUrl, "is not an address")
  .transform(normalizeUrl);

export const FetchFlagsSchema = z.object({
  timeout: CountFlagSchema.optional(),
  userAgent: z.string().optional(),
  config: z.string().optional(),
});
