import OpenAI from "openai";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("TextToSpeech");

export interface TTSOptions {
  voice?: "alloy" | "echo" | "fable" | "onyx" | "nova" | "shimmer";
  speed?: number;
  format?: "mp3" | "opus" | "aac" | "flac";
}

export async function synthesizeSpeech(text: string, options?: TTSOptions): Promise<ArrayBuffer> {
  const openai = new OpenAI();

  const response = await openai.audio.speech.create({
    model: "tts-1",
    voice: options?.voice || "alloy",
    input: text,
    response_format: options?.format || "mp3",
    speed: options?.speed || 1.0,
  });

  const buffer = await response.arrayBuffer();
  log.info(`文字转语音完成: ${text.slice(0, 30)}... (${buffer.byteLength} bytes)`);

  return buffer;
}
