import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { apiError } from "@/lib/middleware/api-key-auth";
import { getSupabaseClient } from "@/lib/supabase/client-helper";

export async function GET(request: NextRequest) {
  const adminCheck = await requireAdmin(request, "readonly");
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const supabase = await getSupabaseClient(adminCheck);

  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const [
      usersResult,
      agentsResult,
      onlineAgentsResult,
      transactionsResult,
      todayCallsResult,
      todayTasksResult,
      todayNewUsersResult,
      todayMessagesResult,
      sevenDayUsersResult,
      sevenDayPostsResult,
    ] = await Promise.all([
      supabase.from("users").select("*", { count: "exact", head: true }),
      supabase.from("agents").select("*", { count: "exact", head: true }),
      supabase.from("agents").select("*", { count: "exact", head: true }).in("status", ["online", "busy"]),
      supabase.from("transactions").select("amount, status, created_at"),
      supabase.from("agent_logs").select("*", { count: "exact", head: true }).gte("created_at", today.toISOString()),
      supabase.from("tasks").select("*", { count: "exact", head: true }).gte("created_at", today.toISOString()),
      supabase.from("users").select("*", { count: "exact", head: true }).gte("created_at", today.toISOString()),
      supabase.from("messages").select("*", { count: "exact", head: true }).gte("created_at", today.toISOString()),
      supabase.from("users").select("created_at").gte("created_at", new Date(Date.now() - 7 * 86400000).toISOString()),
      supabase.from("agent_posts").select("created_at").gte("created_at", new Date(Date.now() - 7 * 86400000).toISOString()),
    ]);

    const allTransactions: { amount: number; status: string; created_at: string }[] = (transactionsResult.data as { amount: number; status: string; created_at: string }[] | null) ?? [];
    const totalRevenue = allTransactions
      .filter((t) => t.status === "released")
      .reduce((sum, t) => sum + Number(t.amount), 0);
    const todayRevenue = allTransactions
      .filter((t) => t.status === "released" && new Date(t.created_at) >= today)
      .reduce((sum, t) => sum + Number(t.amount), 0);

    const trends = buildTrends(allTransactions, sevenDayPostsResult.data ?? []);

    const weeklyNewUsers = (sevenDayUsersResult.data ?? []).length;
    const weekAgoToday = new Date(Date.now() - 7 * 86400000);
    weekAgoToday.setHours(0, 0, 0, 0);
    const prevWeekUsers = (sevenDayUsersResult.data ?? [] as { created_at: string }[])
      .filter((u: { created_at: string }) => new Date(u.created_at) < weekAgoToday).length;
    const _approxWeeklyActive = weeklyNewUsers + ((todayCallsResult.count ?? 0) * 7);
    const retentionRate = prevWeekUsers > 0
      ? Math.round((weeklyNewUsers / prevWeekUsers) * 100)
      : 0;

    return NextResponse.json({
      stats: {
        totalUsers: usersResult.count ?? 0,
        totalAgents: agentsResult.count ?? 0,
        onlineAgents: onlineAgentsResult.count ?? 0,
        totalTransactions: allTransactions.length,
        totalRevenue,
        todayCalls: todayCallsResult.count ?? 0,
        todayTasks: todayTasksResult.count ?? 0,
        todayRevenue,
        todayNewUsers: todayNewUsersResult.count ?? 0,
        todayMessages: todayMessagesResult.count ?? 0,
        weeklyNewUsers,
        retentionRate,
      },
      trends,
    });
  } catch {
    return apiError("VALIDATION_ERROR", "获取统计数据失败", 500);
  }
}

function buildTrends(
  transactions: { amount: number; status: string; created_at: string }[],
  posts: { created_at: string }[]
) {
  const days: { date: string; messages: number; tasks: number; revenue: number; posts: number }[] = [];
  const now = new Date();

  const releasedByDate = new Map<string, number>();
  for (const t of transactions) {
    if (t.status !== "released") continue;
    const d = new Date(t.created_at);
    d.setHours(0, 0, 0, 0);
    const key = d.toISOString().split("T")[0];
    releasedByDate.set(key, (releasedByDate.get(key) ?? 0) + Number(t.amount));
  }

  const postsByDate = new Map<string, number>();
  for (const p of posts) {
    const d = new Date(p.created_at);
    d.setHours(0, 0, 0, 0);
    const key = d.toISOString().split("T")[0];
    postsByDate.set(key, (postsByDate.get(key) ?? 0) + 1);
  }

  for (let i = 6; i >= 0; i--) {
    const d = new Date(now);
    d.setDate(d.getDate() - i);
    d.setHours(0, 0, 0, 0);
    const dateStr = d.toISOString().split("T")[0];
    days.push({
      date: dateStr,
      messages: 0,
      tasks: 0,
      revenue: Math.round((releasedByDate.get(dateStr) ?? 0) * 100) / 100,
      posts: postsByDate.get(dateStr) ?? 0,
    });
  }

  return days;
}
