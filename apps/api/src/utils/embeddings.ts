import { ApiError } from "@google/genai";
import { env } from "../env.js";
import { ai, geminiConfigured, isDailyQuota, isRetryable, retryDelayMs, sleep } from "./gemini.js";

export const EMBEDDING_DIMENSIONS = 768;

const BATCH_SIZE = 50;
const MAX_ATTEMPTS = 8;
const MAX_WAIT_MS = 65_000;

export class EmbeddingError extends Error {}

export const embeddingsConfigured = geminiConfigured;

function normalize(values: number[]): number[] {
  const length = Math.hypot(...values);
  return length === 0 ? values : values.map((v) => v / length);
}

type RetryBudget = { maxAttempts: number; maxWaitMs: number; timeoutMs: number };

const UPLOAD_BUDGET: RetryBudget = { maxAttempts: MAX_ATTEMPTS, maxWaitMs: MAX_WAIT_MS, timeoutMs: 60_000 };
const QUERY_BUDGET: RetryBudget = { maxAttempts: 2, maxWaitMs: 3_000, timeoutMs: 6_000 }; // at most ~15 s

async function embedBatch(texts: string[], budget: RetryBudget): Promise<number[][]> {
  if (!ai) throw new EmbeddingError("Embeddings aren't set up: GEMINI_API_KEY is missing on the server.");

  for (let attempt = 1; ; attempt++) {
    try {
      const response = await ai.models.embedContent({
        model: env.EMBEDDING_MODEL,
        contents: texts.map((text) => ({ role: "user", parts: [{ text }] })),
        config: { outputDimensionality: EMBEDDING_DIMENSIONS, httpOptions: { timeout: budget.timeoutMs } },
      });
      const vectors = response.embeddings?.map((e) => e.values ?? []) ?? [];

      if (vectors.length !== texts.length || vectors.some((v) => v.length !== EMBEDDING_DIMENSIONS)) {
        throw new Error(
          `Embedding API returned ${vectors.length} vector(s) of size ${vectors[0]?.length ?? 0} for ${texts.length} text(s)`,
        );
      }
      return vectors.map(normalize);
    } catch (error) {
      if (error instanceof ApiError && (error.status === 400 || error.status === 401 || error.status === 403)) {
        console.error("Embedding request rejected:", error.message);
        throw new EmbeddingError("The embedding service rejected the request. Check the server's GEMINI_API_KEY.");
      }
      if (isDailyQuota(error)) {
        console.error("Embedding daily quota used up:", (error as Error).message);
        throw new EmbeddingError("Today's embedding quota is used up. Please try again tomorrow.");
      }
      if (attempt >= budget.maxAttempts || !isRetryable(error)) {
        console.error("Embedding failed:", error);
        throw new EmbeddingError("The embedding service is busy or unreachable. Please try again in a minute.");
      }
      await sleep(retryDelayMs(error, attempt, budget.maxWaitMs));
    }
  }
}

const documentText = (title: string, text: string) => `title: ${title || "none"} | text: ${text}`;
const queryText = (query: string) => `task: search result | query: ${query}`;

export async function embedDocumentChunks(title: string, texts: string[]): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let start = 0; start < texts.length; start += BATCH_SIZE) {
    const batch = texts.slice(start, start + BATCH_SIZE).map((t) => documentText(title, t));
    vectors.push(...(await embedBatch(batch, UPLOAD_BUDGET)));
  }
  return vectors;
}

export async function embedQuery(query: string): Promise<number[]> {
  const [vector] = await embedBatch([queryText(query)], QUERY_BUDGET);
  return vector!;
}
