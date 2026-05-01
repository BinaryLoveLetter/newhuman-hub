import OpenAI from "openai";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("SpeechToText");

export interface STTResult {
  text: string;
  language?: string;
  duration?: number;
}

export async function transcribeAudio(audioBuffer: ArrayBuffer, filename: string, mimeType: string): Promise<STTResult> {
  const openai = new OpenAI();

  const file = new File([audioBuffer], filename, { type: mimeType });

  const response = await openai.audio.transcriptions.create({
    model: "whisper-1",
    file,
    language: "zh",
    response_format: "verbose_json",
  });

  log.info(`语音转文字完成: ${response.text.slice(0, 50)}...`);

  return {
    text: response.text,
    language: response.language,
    duration: response.duration,
  };
}
