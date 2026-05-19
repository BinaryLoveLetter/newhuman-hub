// ============================================================
// 收益分配 API —— 查询开发者收益
// GET: 获取收益汇总/明细
// POST: 分配指定交易的收益
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { revenueDistribution } from "@/lib/economy/distribution";
import { requireAdmin } from "@/lib/middleware/admin-auth";

import { badRequest, unauthorized, validationError } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return unauthorized();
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
  } catch {
    return NextResponse.json(
      { error: "查询失败" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const adminCheck = await requireAdmin(request, "admin");
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  let body: { transactionId?: string };
  try {
    body = await request.json();
  } catch {
    return validationError("请求体格式错误");
  }

  if (!body.transactionId) {
    return badRequest("缺少 transactionId");
  }

  try {
    const result = await revenueDistribution.distribute(body.transactionId);
    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, request, undefined, "分配失败");
  }
}
