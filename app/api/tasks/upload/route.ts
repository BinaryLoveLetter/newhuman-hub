import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const formData = await request.formData();
    const file = formData.get("file") as File | null;
    const taskId = formData.get("taskId") as string;

    if (!file || !taskId) return NextResponse.json({ error: "缺少文件或任务ID" }, { status: 400 });

    const { data: task } = await supabase
      .from("tasks")
      .select("creator_id, accepted_agent_id, accepted_agent:agents!tasks_accepted_agent_id_fkey(owner_id)")
      .eq("id", taskId)
      .single();

    if (!task) return NextResponse.json({ error: "任务不存在" }, { status: 404 });

    const t = task as Record<string, unknown>;
    const isCreator = t.creator_id === user.id;
    const acceptedAgent = t.accepted_agent as { owner_id: string } | null;
    const isAgentOwner = acceptedAgent?.owner_id === user.id;

    if (!isCreator && !isAgentOwner) {
      return NextResponse.json({ error: "无权上传附件到此任务" }, { status: 403 });
    }

    if (file.size > 5 * 1024 * 1024) {
      return NextResponse.json({ error: "文件大小不能超过 5MB" }, { status: 400 });
    }

    const fileExt = file.name.split(".").pop() ?? "bin";
    const fileName = `task-${taskId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${fileExt}`;

    const bucketName = "task-attachments";

    const { data: buckets } = await supabase.storage.listBuckets();
    const bucketExists = (buckets ?? []).some(b => b.name === bucketName);
    if (!bucketExists) {
      const bucketClient = supabase as unknown as { storage: { createBucket: (name: string, opts: Record<string, unknown>) => Promise<unknown> } };
      await bucketClient.storage.createBucket(bucketName, { public: true });
    }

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

    const { data: urlData } = supabase
      .storage
      .from(bucketName)
      .getPublicUrl(fileName);

    const attachment = {
      name: file.name,
      url: urlData.publicUrl,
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
      return NextResponse.json({ error: "附件信息保存失败" }, { status: 500 });
    }

    return NextResponse.json({ success: true, attachment });
  } catch {
    return NextResponse.json({ error: "上传失败" }, { status: 500 });
  }
}