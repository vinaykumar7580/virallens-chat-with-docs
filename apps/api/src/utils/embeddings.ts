import { ApiError, GoogleGenAI } from "@google/genai";
import { env } from "../env.js";

export const EMBEDDING_DIMENSIONS = 768; 


const BATCH_SIZE = 50;
const MAX_ATTEMPTS = 8;
const MAX_WAIT_MS = 65_000;

export class EmbeddingError extends Error {}

const ai = env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: env.GEMINI_API_KEY }) : null;

export const embeddingsConfigured = ai !== null;

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

function normalize(values: number[]): number[] {
  const length = Math.hypot(...values);
  return length === 0 ? values : values.map((v) => v / length);
}

function isRetryable(error: unknown): boolean {
  if (error instanceof ApiError) return error.status === 429 || error.status >= 500;
  return true;
}

function isDailyQuota(error: unknown): boolean {
  return error instanceof ApiError && error.status === 429 && /per ?day/i.test(error.message);
}

function retryDelayMs(error: unknown, attempt: number): number {
  const suggested = error instanceof ApiError ? /retry in ([\d.]+)s/i.exec(error.message)?.[1] : undefined;
  const ms = suggested ? Number(suggested) * 1000 + 1000 : 1000 * 2 ** (attempt - 1); // else 1 s, 2 s, 4 s…
  return Math.min(ms, MAX_WAIT_MS);
}

async function embedBatch(texts: string[]): Promise<number[][]> {
  if (!ai) throw new EmbeddingError("Embeddings aren't set up: GEMINI_API_KEY is missing on the server.");

  for (let attempt = 1; ; attempt++) {
    try {
      const response = await ai.models.embedContent({
        model: env.EMBEDDING_MODEL,
        contents: texts.map((text) => ({ role: "user", parts: [{ text }] })),
        config: { outputDimensionality: EMBEDDING_DIMENSIONS },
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
      if (attempt >= MAX_ATTEMPTS || !isRetryable(error)) {
        console.error("Embedding failed:", error);
        throw new EmbeddingError("The embedding service is busy or unreachable. Please try again in a minute.");
      }
      await sleep(retryDelayMs(error, attempt));
    }
  }
}

const documentText = (title: string, text: string) => `title: ${title || "none"} | text: ${text}`;
const queryText = (query: string) => `task: search result | query: ${query}`;

export async function embedDocumentChunks(title: string, texts: string[]): Promise<number[][]> {
  const vectors: number[][] = [];
  for (let start = 0; start < texts.length; start += BATCH_SIZE) {
    const batch = texts.slice(start, start + BATCH_SIZE).map((t) => documentText(title, t));
    vectors.push(...(await embedBatch(batch)));
  }
  return vectors;
}

export async function embedQuery(query: string): Promise<number[]> {
  const [vector] = await embedBatch([queryText(query)]);
  return vector!;
}
