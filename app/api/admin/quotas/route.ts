// ============================================================
// 管理员配额管理 API
// GET: 获取所有 Agent 配额
// ============================================================

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";

export async function GET() {
  const adminCheck = await requireAdmin();
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const supabase = await createClient();

  try {
    const { data, error } = await supabase
      .from("agent_quotas")
      .select("*, agents(name)")
      .order("daily_token_used", { ascending: false });

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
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
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "获取配额数据失败" },
      { status: 500 }
    );
  }
}
