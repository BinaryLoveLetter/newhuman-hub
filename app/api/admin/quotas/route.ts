// ============================================================
// 管理员配额管理 API
// GET: 获取所有 Agent 配额
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { getSupabaseClient } from "@/lib/supabase/client-helper";

import { internalError } from "@/lib/http/errors";
export async function GET(request: NextRequest) {
  const adminCheck = await requireAdmin(request, "readonly");
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const supabase = await getSupabaseClient(adminCheck);

  try {
    const { data, error } = await supabase
      .from("agent_quotas")
      .select("*, agents(name)")
      .order("daily_token_used", { ascending: false });

    if (error) {
      return internalError("查询配额失败");
    }

    const quotas = (data ?? []).map((q: Record<string, unknown>) => ({
      agentId: q.agent_id,
      agentName: (q.agents as Record<string, unknown> | null)?.name ?? "未知",
      dailyTokenLimit: q.daily_token_limit as number,
      dailyTokenUsed: q.daily_token_used as number,
      dailyRequestLimit: q.daily_request_limit as number,
      dailyRequestUsed: q.daily_request_used as number,
      maxConcurrentTasks: q.max_concurrent_tasks as number,
      resetAt: q.reset_at as string | null,
    }));

    return NextResponse.json({ quotas });
  } catch {
    return NextResponse.json(
      { error: "获取配额数据失败" },
      { status: 500 }
    );
  }
}
