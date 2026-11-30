import { GoogleGenAI } from "@google/genai";

export const GROQ_ASR_MODEL = "whisper-large-v3-turbo";
export const GEMINI_FAST_MODEL = "gemini-3.5-flash-lite";
export const GEMINI_REASONING_MODEL = "gemini-3.5-flash";

export function hasGeminiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function hasGroqKey(): boolean {
  return Boolean(process.env.GROQ_API_KEY?.trim());
}

type GenerateParams = Parameters<GoogleGenAI["models"]["generateContent"]>[0];

export async function generateGeminiWithFallback(
  params: Omit<GenerateParams, "model"> & { model?: string },
) {
  if (!hasGeminiKey()) throw new Error("Key not set: GEMINI_API_KEY is not configured.");
  const primary = params.model ?? GEMINI_REASONING_MODEL;
  const models = [...new Set([
    primary,
    "gemini-3.5-flash-lite",
    "gemini-3.5-flash",
    "gemini-2.5-flash",
  ])];
  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!.trim(),
    httpOptions: { apiVersion: "v1beta" },
  });
  let lastError: unknown;

  for (const model of models) {
    try {
      const response = await ai.models.generateContent({ ...params, model });
      console.info(`Gemini generation succeeded with model ${model}`);
      return response;
    } catch (error) {
      lastError = error;
      const candidate = error as {
        status?: number | string;
        code?: number | string;
        statusCode?: number | string;
        message?: string;
      };
      const errorText = [
        candidate?.status,
        candidate?.code,
        candidate?.statusCode,
        candidate?.message,
      ].join(" ").toLowerCase();
      const status = Number(candidate?.status ?? candidate?.statusCode ?? candidate?.code);
      const recoverable =
        [400, 404, 429, 503].includes(status) ||
        /\b(400|404|429|503)\b/.test(errorText) ||
        errorText.includes("rate limit");

      if (!recoverable) throw error;
      console.warn(`Gemini model ${model} failed with a recoverable error; trying fallback`, error);
    }
  }

  throw lastError instanceof Error ? lastError : new Error("Gemini generation failed for all configured models.");
}

export function createGeminiClient() {
  if (!hasGeminiKey()) throw new Error("Key not set: GEMINI_API_KEY is not configured.");
  return new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY!.trim(),
    httpOptions: { apiVersion: "v1beta" },
  });
}
