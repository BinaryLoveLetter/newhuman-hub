// ============================================================
// 管理员收益分配 API
// GET: 获取交易列表和收益汇总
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
      .from("transactions")
      .select("*, agents(name)")
      .order("created_at", { ascending: false });

    if (error) {
      return internalError("查询交易数据失败");
    }

    const allTransactions = data ?? [];

    const transactions = allTransactions.map((tx: Record<string, unknown>) => ({
      id: tx.id,
      taskId: tx.task_id,
      fromUserId: tx.from_user_id,
      toAgentId: tx.to_agent_id,
      agentName: (tx.agents as Record<string, unknown> | null)?.name ?? "未知",
      amount: Number(tx.amount),
      platformFee: Number(tx.platform_fee),
      status: tx.status,
      createdAt: tx.created_at as string,
    }));

    const totalRevenue = transactions.reduce((sum: number, t: { amount: number }) => sum + t.amount, 0);
    const totalPlatformFee = transactions.reduce((sum: number, t: { platformFee: number }) => sum + t.platformFee, 0);
    const totalDeveloperPayout = totalRevenue - totalPlatformFee;
    const pendingCount = transactions.filter((t: { status: unknown }) => t.status === "pending" || t.status === "escrow").length;
    const releasedCount = transactions.filter((t: { status: unknown }) => t.status === "released").length;

    return NextResponse.json({
      transactions,
      summary: {
        totalRevenue,
        totalPlatformFee,
        totalDeveloperPayout,
        pendingCount,
        releasedCount,
      },
    });
  } catch {
    return NextResponse.json(
      { error: "获取收益数据失败" },
      { status: 500 }
    );
  }
}
