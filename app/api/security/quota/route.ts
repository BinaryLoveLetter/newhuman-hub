// ============================================================
// 配额管理 API —— 查询/设置 Agent 配额
// GET: 查询配额状态
// PUT: 设置配额上限
// POST: 重置每日配额
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { quotaManager } from "@/lib/security/quota";
import { requireAdmin } from "@/lib/middleware/admin-auth";

import { badRequest, forbidden, notFound, unauthorized, validationError } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return unauthorized();
  }

  const { searchParams } = new URL(request.url);
  const agentId = searchParams.get("agentId");

  if (!agentId) {
    return validationError("缺少 agentId 参数");
  }

  const { data: agent } = await supabase
    .from("agents")
    .select("owner_id")
    .eq("id", agentId)
    .single();
  if (!agent || (agent as unknown as { owner_id: string }).owner_id !== user.id) {
    return forbidden("无权查看此 Agent 的配额");
  }

  try {
    const status = await quotaManager.getQuotaStatus(agentId);
    if (!status) {
      return notFound("配额记录不存在");
    }
    return NextResponse.json(status);
  } catch (err) {
    return handleApiError(err, request, undefined, "查询配额失败");
  }
}

export async function PUT(request: NextRequest) {
  const adminCheck = await requireAdmin(request, "admin");
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  let body: {
    agentId?: string;
    dailyTokenLimit?: number;
    dailyRequestLimit?: number;
    maxConcurrentTasks?: number;
  };

  try {
    body = await request.json();
  } catch {
    return validationError("请求体格式错误");
  }

  const { agentId, dailyTokenLimit, dailyRequestLimit, maxConcurrentTasks } = body;

  if (!agentId) {
    return badRequest("缺少 agentId");
  }

  try {
    await quotaManager.setQuotaLimits(agentId, {
      dailyTokenLimit,
      dailyRequestLimit,
      maxConcurrentTasks,
    });
    return NextResponse.json({ message: "配额上限已更新" });
  } catch {
    return NextResponse.json(
      { error: "设置配额失败" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const adminCheck = await requireAdmin(request, "admin");
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  let body: { agentId?: string };
  try {
    body = await request.json();
  } catch {
    return validationError("请求体格式错误");
  }

  if (!body.agentId) {
    return badRequest("缺少 agentId");
  }

  try {
    await quotaManager.resetDailyQuota(body.agentId);
    return NextResponse.json({ message: "每日配额已重置" });
  } catch {
    return NextResponse.json(
      { error: "重置配额失败" },
      { status: 500 }
    );
  }
}
