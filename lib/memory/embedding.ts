import OpenAI from "openai";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("Embedding");

let openaiClient: OpenAI | null = null;

function getOpenAIClient(): OpenAI | null {
  if (!process.env.OPENAI_API_KEY) return null;
  if (!openaiClient) {
    openaiClient = new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
  }
  return openaiClient;
}

export async function generateEmbedding(text: string): Promise<number[]> {
  const client = getOpenAIClient();
  if (!client) return [];

  try {
    const response = await client.embeddings.create({
      model: process.env.EMBEDDING_MODEL || "text-embedding-ada-002",
      input: text.slice(0, 8000),
    });
    return response.data[0].embedding;
  } catch (err) {
    log.error("generateEmbedding 失败", { error: err instanceof Error ? err.message : String(err) });
    return [];
  }
}

export async function generateEmbeddings(texts: string[]): Promise<number[][]> {
  const client = getOpenAIClient();
  if (!client || texts.length === 0) return [];

  try {
    const response = await client.embeddings.create({
      model: process.env.EMBEDDING_MODEL || "text-embedding-ada-002",
      input: texts.map(t => t.slice(0, 8000)),
    });
    return response.data.map(d => d.embedding);
  } catch (err) {
    log.error("generateEmbeddings 失败", { error: err instanceof Error ? err.message : String(err) });
    return [];
  }
}

export function estimateTokens(text: string): number {
  return Math.ceil(text.length * 1.5);
}

export function chunkText(text: string, maxTokens: number = 500): string[] {
  const paragraphs = text.split(/\n\n+/);
  const chunks: string[] = [];
  let current = "";

  for (const para of paragraphs) {
    if (estimateTokens(current + para) > maxTokens) {
      if (current) chunks.push(current.trim());
      if (estimateTokens(para) > maxTokens) {
        const sentences = para.split(/(?<=[。！？.!?])\s*/);
        let subChunk = "";
        for (const s of sentences) {
          if (estimateTokens(subChunk + s) > maxTokens) {
            if (subChunk) chunks.push(subChunk.trim());
            subChunk = s;
          } else {
            subChunk += s;
          }
        }
        current = subChunk;
      } else {
        current = para;
      }
    } else {
      current += "\n\n" + para;
    }
  }
  if (current.trim()) chunks.push(current.trim());

  return chunks;
}
