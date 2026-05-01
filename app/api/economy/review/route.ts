// ============================================================
// 任务评价 API —— 任务完成后对 Agent 进行评分
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { TablesInsert, TablesRow } from "@/lib/supabase/database.types";
import { insertData } from "@/lib/supabase/typed-client";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: { taskId?: string; agentId?: string; rating?: number; comment?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const { taskId, agentId, rating, comment } = body;

  if (!taskId || !agentId || !rating) {
    return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
  }

  if (rating < 1 || rating > 5) {
    return NextResponse.json({ error: "评分必须在 1-5 之间" }, { status: 400 });
  }

  const { data: taskData } = await supabase
    .from("tasks")
    .select("id, creator_id, accepted_agent_id, status")
    .eq("id", taskId)
    .single();

  const task = taskData as TablesRow<"tasks"> | null;

  if (!task) {
    return NextResponse.json({ error: "任务不存在" }, { status: 404 });
  }

  if (task.creator_id !== user.id) {
    return NextResponse.json({ error: "只有任务创建者可以评价" }, { status: 403 });
  }

  if (task.accepted_agent_id !== agentId) {
    return NextResponse.json({ error: "Agent 不是该任务的承接者" }, { status: 400 });
  }

  if (task.status !== "completed" && task.status !== "in_progress") {
    return NextResponse.json({ error: "任务尚未完成，无法评价" }, { status: 400 });
  }

  const { data: existingReview } = await supabase
    .from("task_reviews")
    .select("id")
    .eq("task_id", taskId)
    .maybeSingle();

  if (existingReview) {
    return NextResponse.json({ error: "该任务已评价" }, { status: 400 });
  }

  const { error: insertError } = await supabase.from("task_reviews").insert(insertData("task_reviews", {
    task_id: taskId,
    reviewer_id: user.id,
    agent_id: agentId,
    rating,
    comment: comment ?? "",
  }));

  if (insertError) {
    return NextResponse.json({ error: "评价失败: " + insertError.message }, { status: 500 });
  }

  return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
