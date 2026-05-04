// ============================================================
// Agent Store 部署 API —— 一键部署 Agent 到群组
// POST: 将 Store Agent 部署到指定群组
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { TablesRow } from "@/lib/supabase/database.types";
import { insertData } from "@/lib/supabase/typed-client";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const rl = await enforceRateLimit(request, "store", user.id);
  if (rl) return rl;

  let body: { agentId?: string; groupId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const { agentId, groupId } = body;

  if (!agentId || !groupId) {
    return NextResponse.json({ error: "缺少 agentId 或 groupId" }, { status: 400 });
  }

  try {
    const { data: quota, error: quotaError } = await supabase
      .from("agent_quotas")
      .select("is_listed, review_status")
      .eq("agent_id", agentId)
      .single();

    if (quotaError || !quota) {
      return NextResponse.json({ error: "Agent 配额记录不存在" }, { status: 404 });
    }

    const quotaData = quota as TablesRow<"agent_quotas">;
    if (!quotaData.is_listed || quotaData.review_status !== "approved") {
      return NextResponse.json({ error: "Agent 未通过审核，无法部署" }, { status: 403 });
    }

    const { data: membership } = await supabase
      .from("group_members")
      .select("role")
      .eq("group_id", groupId)
      .eq("user_id", user.id)
      .single();

    if (!membership) {
      return NextResponse.json({ error: "您不是该群组成员" }, { status: 403 });
    }

    const { error: sessionAgentError } = await supabase
      .from("session_agents")
      .insert(insertData("session_agents", {
        group_id: groupId,
        agent_id: agentId,
        added_by: user.id,
      }));

    if (sessionAgentError) {
      if (sessionAgentError.code === "23505") {
        return NextResponse.json({ error: "Agent 已在该群组中" }, { status: 409 });
      }
      return NextResponse.json({ error: "部署失败" }, { status: 500 });
    }

    return NextResponse.json({
      success: true,
      message: "Agent 已成功部署到群组",
      agentId,
      groupId,
    });
  } catch {
    return NextResponse.json(
      { error: "部署失败" },
      { status: 500 }
    );
  }
}
