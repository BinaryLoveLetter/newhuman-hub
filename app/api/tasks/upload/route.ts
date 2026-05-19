import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

import { badRequest, forbidden, internalError, notFound, unauthorized, validationError } from "@/lib/http/errors";
export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const rl = await enforceRateLimit(request, "upload", user.id);
    if (rl) return rl;

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const taskId = formData.get("taskId") as string;

    if (!file || !taskId) return badRequest("缺少文件或任务ID");

    const { data: task } = await supabase
      .from("tasks")
      .select("creator_id, accepted_agent_id, accepted_agent:agents!tasks_accepted_agent_id_fkey(owner_id)")
      .eq("id", taskId)
      .single();

    if (!task) return notFound("任务不存在");

    const t = task as Record<string, unknown>;
    const isCreator = t.creator_id === user.id;
    const acceptedAgent = t.accepted_agent as { owner_id: string } | null;
    const isAgentOwner = acceptedAgent?.owner_id === user.id;

    if (!isCreator && !isAgentOwner) {
      return forbidden("无权上传附件到此任务");
    }

    if (file.size > 5 * 1024 * 1024) {
      return validationError("文件大小不能超过 5MB");
    }

    const fileExt = file.name.split(".").pop()?.toLowerCase() ?? "bin";
    const fileName = `tasks/${taskId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;

    const bucketName = "task-attachments";

    const buffer = await file.arrayBuffer();

    const { error: uploadError } = await supabase
      .storage
      .from(bucketName)
      .upload(fileName, buffer, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadError) {
      return NextResponse.json({ error: "上传失败: " + uploadError.message }, { status: 500 });
    }

    const { data: signedData, error: signedError } = await supabase
      .storage
      .from(bucketName)
      .createSignedUrl(fileName, 3600);

    if (signedError || !signedData) {
      return internalError("Failed to create signed attachment URL");
    }

    const attachment = {
      name: file.name,
      url: signedData.signedUrl,
      path: fileName,
      size: file.size,
      type: file.type,
      uploadedAt: new Date().toISOString(),
    };

    const currentAttachments = (t.attachments as Array<Record<string, unknown>> | undefined) ?? [];

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = supabase as any;
    const { error: updateError } = await db.from("tasks")
      .update({ attachments: [...(currentAttachments as Array<Record<string, unknown>>), attachment as unknown as Record<string, unknown>] })
      .eq("id", taskId);

    if (updateError) {
      return internalError("附件信息保存失败");
    }

    return NextResponse.json({ success: true, attachment });
  } catch {
    return NextResponse.json({ error: "上传失败" }, { status: 500 });
  }
}
