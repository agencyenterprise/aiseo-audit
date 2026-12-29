import type { z } from "zod";

export function parsedWith<Shape>(
  schema: z.ZodType<Shape>,
  input: unknown,
  whatIsWrong = "",
): Shape {
  const parsed = schema.safeParse(input);
  if (!parsed.success)
    throw new Error(
      [whatIsWrong, problemsIn(parsed.error)].filter(Boolean).join(" "),
    );
  return parsed.data;
}

function problemsIn(error: z.ZodError): string {
  return error.issues
    .map((issue) => {
      const where = issue.path.join(".");
      return where ? `${where}: ${issue.message}` : issue.message;
    })
    .join(", ");
}
