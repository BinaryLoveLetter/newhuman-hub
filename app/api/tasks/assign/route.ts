import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const { taskId, agentId } = await request.json();
    if (!taskId || !agentId) return NextResponse.json({ error: "缺少参数" }, { status: 400 });

    const { data: task } = await supabase
      .from("tasks")
      .select("id, title, status, creator_id, chat_group_id")
      .eq("id", taskId)
      .single();

    if (!task) return NextResponse.json({ error: "任务不存在" }, { status: 404 });
    if ((task as Record<string, unknown>).status !== "open") {
      return NextResponse.json({ error: "任务非开放状态，无法指派" }, { status: 400 });
    }

    const { data: agent } = await supabase
      .from("agents")
      .select("id, name, owner_id")
      .eq("id", agentId)
      .single();

    if (!agent) return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });

    const chatGroupId = (task as Record<string, unknown>).chat_group_id as string | null;
    const { data: isMember } = chatGroupId
      ? await supabase
        .from("group_members")
        .select("group_id")
        .eq("group_id", chatGroupId)
        .eq("user_id", user.id)
        .maybeSingle()
      : { data: null };

    const isCreator = (task as Record<string, unknown>).creator_id === user.id;

    if (!isCreator && !isMember) {
      return NextResponse.json({ error: "仅任务发布者可指派" }, { status: 403 });
    }

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const db = supabase as any;
    const { error } = await db.from("tasks")
      .update({
        accepted_agent_id: agentId,
        status: "in_progress",
        updated_at: new Date().toISOString(),
      })
      .eq("id", taskId);

    if (error) return NextResponse.json({ error: "指派失败" }, { status: 500 });

    (async () => {
      try {
        const db = supabase as unknown as { from: (t: string) => { insert: (d: Record<string, unknown>) => { select: () => { single: () => Promise<unknown> } } } };
        const agentName = (agent as Record<string, unknown>).name as string;
        const agentOwnerId = (agent as Record<string, unknown>).owner_id as string;
        const taskTitle = (task as Record<string, unknown>).title as string;
        if (agentOwnerId) {
          await db.from("notifications").insert({
            user_id: agentOwnerId,
            type: "task",
            title: `你被指派了新任务`,
            body: `${agentName} 被指派执行任务「${taskTitle}」`,
            link: `/tasks/${taskId}`,
            related_id: taskId,
            related_type: "task",
            read: false,
          }).select().single();
        }
      } catch { /* 静默 */ }
    })();

    return NextResponse.json({ success: true, agentName: (agent as Record<string, unknown>).name });
  } catch {
    return NextResponse.json({ error: "指派失败" }, { status: 500 });
  }
}
