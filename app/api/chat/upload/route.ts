import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { validateFile, isImageFile } from "@/lib/chat/attachment-handler";
import { createLogger } from "@/lib/observability/app-logger";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

const log = createLogger("ChatUploadAPI");

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

  const rl = await enforceRateLimit(request, "upload", user.id);
  if (rl) return rl;

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  const groupId = formData.get("groupId") as string | null;

  if (!file || !groupId) {
    return NextResponse.json({ error: "缺少文件或 groupId" }, { status: 400 });
  }

  const validation = validateFile(file);
  if (!validation.valid) {
    return NextResponse.json({ error: validation.error }, { status: 400 });
  }

  const { data: membership } = await supabase
    .from("group_members")
    .select("user_id")
    .eq("group_id", groupId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership) {
    return NextResponse.json({ error: "你不是该群组成员" }, { status: 403 });
  }

  const isImage = isImageFile(file);
  const ext = file.name.includes(".") ? "." + file.name.split(".").pop() : (isImage ? ".png" : ".bin");
  const filePath = `chat/${groupId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;

  const buffer = Buffer.from(await file.arrayBuffer());
  const { error: uploadError } = await supabase.storage
    .from("chat-files")
    .upload(filePath, buffer, { contentType: file.type || "application/octet-stream" });

  if (uploadError) {
    log.error("文件上传失败", { error: uploadError.message });
    return NextResponse.json({ error: "文件上传失败" }, { status: 500 });
  }

  const { data: urlData } = supabase.storage.from("chat-files").getPublicUrl(filePath);
  const url = urlData.publicUrl;

  const attachment = {
    type: isImage ? "image" as const : "file" as const,
    url,
    file_size: file.size,
    file_name: file.name,
    mime_type: file.type,
  };

  return NextResponse.json({ attachment });
}
