import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { apiError } from "@/lib/middleware/api-key-auth";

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

    const { count: todayTasks } = await supabase
      .from("tasks")
      .select("*", { count: "exact", head: true })
      .gte("created_at", today.toISOString());

    const todayRevenue = allTransactions
      .filter((t: { status: string }) => t.status === "released")
      .reduce((sum: number, t: { amount: number }) => sum + Number(t.amount), 0);

    const trends = await buildTrends(supabase);

    return NextResponse.json({
      stats: {
        totalUsers: totalUsers ?? 0,
        totalAgents: totalAgents ?? 0,
        onlineAgents: onlineAgents ?? 0,
        totalTransactions: allTransactions.length,
        totalRevenue,
        todayCalls: todayCalls ?? 0,
        todayTasks: todayTasks ?? 0,
        todayRevenue,
      },
      trends,
    });
  } catch {
    return apiError("VALIDATION_ERROR", "获取统计数据失败", 500);
  }
}

async function buildTrends(supabase: Awaited<ReturnType<typeof createClient>>) {
  const days: { date: string; messages: number; tasks: number; revenue: number }[] = [];

  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    d.setHours(0, 0, 0, 0);
    const start = d.toISOString();

    const next = new Date(d);
    next.setDate(next.getDate() + 1);
    const end = next.toISOString();

    const dateStr = d.toISOString().split("T")[0];

    const { count: msgCount } = await supabase
      .from("messages")
      .select("*", { count: "exact", head: true })
      .gte("created_at", start)
      .lt("created_at", end);

    const { count: taskCount } = await supabase
      .from("tasks")
      .select("*", { count: "exact", head: true })
      .gte("created_at", start)
      .lt("created_at", end);

    const { data: dayTx } = await supabase
      .from("transactions")
      .select("amount")
      .eq("status", "released")
      .gte("created_at", start)
      .lt("created_at", end);

    const revenue = (dayTx ?? []).reduce((sum: number, t: { amount: number }) => sum + Number(t.amount), 0);

    days.push({ date: dateStr, messages: msgCount ?? 0, tasks: taskCount ?? 0, revenue: Math.round(revenue * 100) / 100 });
  }

  return days;
}
