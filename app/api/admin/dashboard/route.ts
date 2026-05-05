// ============================================================
// 管理员仪表盘 API —— 返回平台总览统计数据
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";

export async function GET(request: NextRequest) {
  const adminCheck = await requireAdmin(request, "readonly");
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const supabase = await createClient();

  try {
    const { count: totalUsers } = await supabase
      .from("users")
      .select("*", { count: "exact", head: true });

    const { count: totalAgents } = await supabase
      .from("agents")
      .select("*", { count: "exact", head: true });

    const { count: onlineAgents } = await supabase
      .from("agents")
      .select("*", { count: "exact", head: true })
      .in("status", ["online", "busy"]);

    const { data: transactions } = await supabase
      .from("transactions")
      .select("amount, status");

    const allTransactions = transactions ?? [];
    const totalRevenue = allTransactions
      .filter((t: { status: string }) => t.status === "released")
      .reduce((sum: number, t: { amount: number }) => sum + Number(t.amount), 0);

    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const { count: todayCalls } = await supabase
      .from("agent_logs")
      .select("*", { count: "exact", head: true })
      .gte("created_at", today.toISOString());

    return NextResponse.json({
      stats: {
        totalUsers: totalUsers ?? 0,
        totalAgents: totalAgents ?? 0,
        onlineAgents: onlineAgents ?? 0,
        totalTransactions: allTransactions.length,
        totalRevenue,
        todayCalls: todayCalls ?? 0,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "获取统计数据失败" },
      { status: 500 }
    );
  }
}
