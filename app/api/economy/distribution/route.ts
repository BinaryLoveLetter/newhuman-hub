// ============================================================
// 收益分配 API —— 查询开发者收益
// GET: 获取收益汇总/明细
// POST: 分配指定交易的收益
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { revenueDistribution } from "@/lib/economy/distribution";
import { requireAdmin } from "@/lib/middleware/admin-auth";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const detail = searchParams.get("detail") === "true";

  try {
    if (detail) {
      const history = await revenueDistribution.getEarningsHistory(user.id);
      return NextResponse.json({ history, total: history.length });
    }

    const summary = await revenueDistribution.getDeveloperEarnings(user.id);
    return NextResponse.json(summary);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "查询失败" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const adminCheck = await requireAdmin();
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  let body: { transactionId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  if (!body.transactionId) {
    return NextResponse.json({ error: "缺少 transactionId" }, { status: 400 });
  }

  try {
    const result = await revenueDistribution.distribute(body.transactionId);
    return NextResponse.json(result);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "分配失败" },
      { status: 500 }
    );
  }
}
