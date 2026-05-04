import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { transcribeAudio } from "@/lib/voice/speech-to-text";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const rl = await enforceRateLimit(request, "voice", user.id);
    if (rl) return rl;

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    if (!file) return NextResponse.json({ error: "缺少音频文件" }, { status: 400 });

    const validTypes = ["audio/webm", "audio/mp3", "audio/wav", "audio/ogg", "audio/m4a", "audio/mp4"];
    if (!validTypes.includes(file.type) && !file.name.match(/\.(webm|mp3|wav|ogg|m4a|mp4)$/i)) {
      return NextResponse.json({ error: "不支持的音频格式" }, { status: 400 });
    }

    if (file.size > 25 * 1024 * 1024) {
      return NextResponse.json({ error: "音频文件不能超过 25MB" }, { status: 400 });
    }

    const arrayBuffer = await file.arrayBuffer();
    const result = await transcribeAudio(arrayBuffer, file.name, file.type);

    return NextResponse.json({ text: result.text, language: result.language, duration: result.duration });
  } catch (e) {
    const message = e instanceof Error ? e.message : "语音转文字失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
