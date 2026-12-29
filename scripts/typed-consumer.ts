import { AnswerSchema, analyzeHtml, collectWave } from "aiseo-audit";
import type {
  AnalyzerResultType,
  AnswerType,
  WaveCollectionType,
} from "aiseo-audit";

export async function useTheShippedTypes(): Promise<void> {
  const audit: AnalyzerResultType = analyzeHtml({
    html: "<p>A page</p>",
    url: "https://example.com/guide",
  });
  const answer: AnswerType = AnswerSchema.parse({});
  const wave: WaveCollectionType = await collectWave({
    studyFolder: "./study",
    brand: { name: "Example" },
    questions: ["A question"],
    assistants: [{ provider: "openai", model: "a-model" }],
    repeats: 2,
  });

  const score: number = audit.overallScore;
  const status: "answered" | "failed" = answer.status;
  const ratesReported: number = wave.rates.length;

  // @ts-expect-error
  const failsUnlessTheScoreIsTypedAsANumber: string = audit.overallScore;
  await collectWave({
    studyFolder: "./study",
    brand: { name: "Example" },
    questions: ["A question"],
    assistants: [{ provider: "openai", model: "a-model" }],
    // @ts-expect-error
    repeats: "fails unless repeats is typed as a number",
  });

  console.log(
    score,
    status,
    ratesReported,
    failsUnlessTheScoreIsTypedAsANumber,
  );
}
