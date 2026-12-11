import { ApiError, GoogleGenAI } from "@google/genai";
import { env } from "../env.js";

export const ai = env.GEMINI_API_KEY ? new GoogleGenAI({ apiKey: env.GEMINI_API_KEY }) : null;

export const geminiConfigured = ai !== null;

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export function isRetryable(error: unknown): boolean {
  if (error instanceof ApiError) return error.status === 429 || error.status >= 500;
  return true;
}

export function isRejected(error: unknown): boolean {
  return error instanceof ApiError && [400, 401, 403, 404].includes(error.status);
}

export function isDailyQuota(error: unknown): boolean {
  return error instanceof ApiError && error.status === 429 && /per ?day/i.test(error.message);
}

export function retryDelayMs(error: unknown, attempt: number, maxWaitMs: number): number {
  const suggested = error instanceof ApiError ? /retry in ([\d.]+)s/i.exec(error.message)?.[1] : undefined;
  const ms = suggested ? Number(suggested) * 1000 + 1000 : 1000 * 2 ** (attempt - 1);
  return Math.min(ms, maxWaitMs);
}
