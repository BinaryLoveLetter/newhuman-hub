import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { synthesizeSpeech } from "@/lib/voice/text-to-speech";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const rl = await enforceRateLimit(request, "voice", user.id);
    if (rl) return rl;

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { text, voice, groupId } = body as { text?: string; voice?: string; groupId?: string };
    if (!text) return NextResponse.json({ error: "缺少 text" }, { status: 400 });
    if (text.length > 4096) return NextResponse.json({ error: "文本过长，最多 4096 字符" }, { status: 400 });

    const audioBuffer = await synthesizeSpeech(text, {
      voice: (voice as "alloy" | "echo" | "fable" | "onyx" | "nova" | "shimmer") || undefined,
    });

    const fileName = `tts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.mp3`;
    const storagePath = groupId ? `chat/${groupId}/${fileName}` : `tts/${user.id}/${fileName}`;

    const { error: uploadError } = await supabase.storage
      .from("chat-files")
      .upload(storagePath, audioBuffer, { contentType: "audio/mpeg", upsert: false });

    if (uploadError) return NextResponse.json({ error: "上传语音文件失败" }, { status: 500 });

    const { data: { publicUrl } } = supabase.storage.from("chat-files").getPublicUrl(storagePath);

    return NextResponse.json({ audioUrl: publicUrl, duration: Math.ceil(text.length / 5) });
  } catch (e) {
    const message = e instanceof Error ? e.message : "文字转语音失败";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
