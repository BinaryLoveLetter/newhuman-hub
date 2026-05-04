// ============================================================
// Agent Store 提交 API —— 开发者提交 Agent 上架申请
// POST: 提交上架申请
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { TablesRow } from "@/lib/supabase/database.types";
import { updateData } from "@/lib/supabase/typed-client";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    const rl = await enforceRateLimit(request, "store", user.id);
    if (rl) return rl;

  let body: { agentId?: string; description?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const { agentId } = body;
  if (!agentId) {
    return NextResponse.json({ error: "缺少 agentId" }, { status: 400 });
  }

  const { data: agent, error: agentError } = await supabase
    .from("agents")
    .select("id")
    .eq("id", agentId)
    .eq("owner_id", user.id)
    .single();

  if (agentError || !agent) {
    return NextResponse.json({ error: "Agent 不存在或不属于当前用户" }, { status: 403 });
  }

  const { data: quota, error: quotaError } = await supabase
    .from("agent_quotas")
    .select("review_status")
    .eq("agent_id", agentId)
    .single();

  if (quotaError || !quota) {
    return NextResponse.json({ error: "Agent 配额记录不存在" }, { status: 404 });
  }

  const currentStatus = (quota as TablesRow<"agent_quotas">).review_status;
  if (currentStatus === "pending") {
    return NextResponse.json({ error: "Agent 已在审核中" }, { status: 409 });
  }

  if (currentStatus === "approved") {
    return NextResponse.json({ error: "Agent 已通过审核" }, { status: 409 });
  }

  const { error: updateError } = await supabase
    .from("agent_quotas")
    .update(updateData("agent_quotas", {
      review_status: "pending",
      developer_id: user.id,
    }))
    .eq("agent_id", agentId);

  if (updateError) {
    return NextResponse.json({ error: "提交审核失败" }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    message: "Agent 已提交上架审核",
    agentId,
  });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
