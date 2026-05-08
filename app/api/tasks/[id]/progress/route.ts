import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/observability/app-logger";

export async function PUT(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id: taskId } = await params;

  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const log = createLogger("task_progress_update");

    const { data: task } = await supabase
      .from("tasks")
      .select("*, accepted_agent:agents!tasks_accepted_agent_id_fkey(owner_id)")
      .eq("id", taskId)
      .single();

    if (!task) return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    if (!(task as Record<string, unknown>).accepted_agent) {
      return NextResponse.json({ error: "任务尚未被接单" }, { status: 400 });
    }

    const { progress } = await request.json();
    const progressNum = Math.min(Math.max(Number(progress) || 0, 0), 100);

    const acceptedAgent = (task as Record<string, unknown>).accepted_agent as { owner_id: string } | null;
    const agentOwnerId = acceptedAgent?.owner_id;

    if (!agentOwnerId || agentOwnerId !== user.id) {
      return NextResponse.json({ error: "仅接单 Agent 的所有者可更新进度" }, { status: 403 });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = supabase as any;
    const { error } = await db.from("tasks").update({ progress: progressNum }).eq("id", taskId);

    if (error) {
      log.error("进度更新失败", { taskId, error: error.message });
      return NextResponse.json({ error: "更新失败: " + error.message }, { status: 500 });
    }

    if (progressNum === 100) {
      try {
        const taskData = task as Record<string, unknown>;
        const creatorId = taskData.creator_id as string;
        const taskTitle = taskData.title as string;

        const { data: agentData } = await supabase
          .from("agents")
          .select("name")
          .eq("id", taskData.accepted_agent_id as string)
          .single();

        const agentName = (agentData as { name: string } | null)?.name ?? "Agent";

        (async () => {
          try {
            const db = supabase as unknown as { from: (t: string) => { insert: (d: Record<string, unknown>) => { select: () => { single: () => Promise<unknown> } } } };
            await db.from("notifications").insert({
              user_id: creatorId,
              type: "task",
              title: `${agentName} 已完成任务`,
              body: `任务「${taskTitle}」进度已更新至 100%`,
              link: `/tasks/${taskId}`,
              related_id: taskId,
              related_type: "task",
              read: false,
            }).select().single();
          } catch { /* 静默 */ }
        })();
      } catch { /* 静默 */ }
    }

    return NextResponse.json({ success: true, progress: progressNum });
  } catch {
    return NextResponse.json({ error: "更新进度失败" }, { status: 500 });
  }
}