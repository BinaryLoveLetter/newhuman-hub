import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { transcribeAudio } from "@/lib/voice/speech-to-text";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

import { badRequest, unauthorized, validationError } from "@/lib/http/errors";
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const rl = await enforceRateLimit(request, "voice", user.id);
    if (rl) return rl;

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    if (!file) return badRequest("缺少音频文件");

    const validTypes = ["audio/webm", "audio/mp3", "audio/wav", "audio/ogg", "audio/m4a", "audio/mp4"];
    if (!validTypes.includes(file.type) && !file.name.match(/\.(webm|mp3|wav|ogg|m4a|mp4)$/i)) {
      return validationError("不支持的音频格式");
    }

    if (file.size > 25 * 1024 * 1024) {
      return validationError("音频文件不能超过 25MB");
    }

    const arrayBuffer = await file.arrayBuffer();
    const result = await transcribeAudio(arrayBuffer, file.name, file.type);

    return NextResponse.json({ text: result.text, language: result.language, duration: result.duration });
  } catch {
    return NextResponse.json({ error: "语音转文字失败" }, { status: 500 });
  }
}
