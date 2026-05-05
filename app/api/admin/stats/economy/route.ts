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
    const { data: transactions } = await supabase
      .from("transactions")
      .select("id, amount, status, platform_fee, agent_income, created_at, released_at");

    const txList = transactions ?? [];

    const statusDistribution: Record<string, number> = {};
    let totalAmount = 0;
    let totalPlatformFee = 0;
    let totalAgentIncome = 0;

    for (const tx of txList as Record<string, unknown>[]) {
      const status = tx.status as string;
      statusDistribution[status] = (statusDistribution[status] ?? 0) + 1;
      totalAmount += Number(tx.amount ?? 0);
      totalPlatformFee += Number(tx.platform_fee ?? 0);
      totalAgentIncome += Number(tx.agent_income ?? 0);
    }

    const { data: agentIncomeData } = await supabase
      .from("transactions")
      .select("to_agent_id, agent_income")
      .eq("status", "released");

    const agentIncomeMap = new Map<string, number>();
    for (const row of (agentIncomeData ?? []) as Record<string, unknown>[]) {
      const agentId = row.to_agent_id as string;
      const income = Number(row.agent_income ?? 0);
      agentIncomeMap.set(agentId, (agentIncomeMap.get(agentId) ?? 0) + income);
    }

    const { data: agents } = await supabase
      .from("agents")
      .select("id, name");

    const agentMap = new Map(
      (agents ?? []).map((a: Record<string, unknown>) => [a.id as string, a.name as string])
    );

    const agentRanking = Array.from(agentIncomeMap.entries())
      .map(([agentId, income]) => ({
        agentId,
        agentName: agentMap.get(agentId) ?? "Unknown",
        totalIncome: income,
      }))
      .sort((a, b) => b.totalIncome - a.totalIncome)
      .slice(0, 20);

    return NextResponse.json({
      summary: {
        totalTransactions: txList.length,
        totalAmount: Math.round(totalAmount * 100) / 100,
        totalPlatformFee: Math.round(totalPlatformFee * 100) / 100,
        totalAgentIncome: Math.round(totalAgentIncome * 100) / 100,
      },
      statusDistribution,
      agentRanking,
    });
  } catch {
    return apiError("VALIDATION_ERROR", "获取经济统计失败", 500);
  }
}
