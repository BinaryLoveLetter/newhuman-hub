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

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const agentId = searchParams.get("agentId");

  if (!agentId) {
    return NextResponse.json({ error: "缺少 agentId 参数" }, { status: 400 });
  }

  const { data: agent } = await supabase
    .from("agents")
    .select("owner_id")
    .eq("id", agentId)
    .single();
  if (!agent || (agent as unknown as { owner_id: string }).owner_id !== user.id) {
    return NextResponse.json({ error: "无权查看此 Agent 的配额" }, { status: 403 });
  }

  try {
    const status = await quotaManager.getQuotaStatus(agentId);
    if (!status) {
      return NextResponse.json({ error: "配额记录不存在" }, { status: 404 });
    }
    return NextResponse.json(status);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "查询配额失败" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  const adminCheck = await requireAdmin();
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
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const { agentId, dailyTokenLimit, dailyRequestLimit, maxConcurrentTasks } = body;

  if (!agentId) {
    return NextResponse.json({ error: "缺少 agentId" }, { status: 400 });
  }

  try {
    await quotaManager.setQuotaLimits(agentId, {
      dailyTokenLimit,
      dailyRequestLimit,
      maxConcurrentTasks,
    });
    return NextResponse.json({ message: "配额上限已更新" });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "设置配额失败" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const adminCheck = await requireAdmin();
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  let body: { agentId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  if (!body.agentId) {
    return NextResponse.json({ error: "缺少 agentId" }, { status: 400 });
  }

  try {
    await quotaManager.resetDailyQuota(body.agentId);
    return NextResponse.json({ message: "每日配额已重置" });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "重置配额失败" },
      { status: 500 }
    );
  }
}
