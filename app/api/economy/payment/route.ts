// ============================================================
// 支付 API —— 托管支付、释放、退款、争议
// POST /api/economy/payment: 创建托管
// PUT /api/economy/payment: 释放/退款/争议
// GET /api/economy/payment: 查询交易
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { escrowPayment } from "@/lib/economy/payment";
import type { TablesRow } from "@/lib/supabase/database.types";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const rl = await enforceRateLimit(request, "payment", user.id);
  if (rl) return rl;

  let body: {
    taskId?: string;
    toAgentId?: string;
    amount?: number;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const { taskId, toAgentId, amount } = body;

  if (!taskId || !toAgentId || !amount) {
    return NextResponse.json(
      { error: "缺少必要参数: taskId, toAgentId, amount" },
      { status: 400 }
    );
  }

  try {
    const result = await escrowPayment.createEscrow({
      taskId,
      fromUserId: user.id,
      toAgentId,
      amount,
    });

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "创建托管失败" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: {
    transactionId?: string;
    action?: "release" | "refund" | "dispute";
    reason?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const { transactionId, action, reason } = body;

  if (!transactionId || !action) {
    return NextResponse.json(
      { error: "缺少必要参数: transactionId, action" },
      { status: 400 }
    );
  }

  try {
    const { data: txData } = await supabase
      .from("transactions")
      .select("from_user_id")
      .eq("id", transactionId)
      .single();

    if (txData && (action === "release" || action === "dispute" || action === "refund")) {
      if ((txData as TablesRow<"transactions">).from_user_id !== user.id) {
        return NextResponse.json({ error: "无权操作此交易" }, { status: 403 });
      }
    }

    let result;

    switch (action) {
      case "release":
        result = await escrowPayment.releasePayment(transactionId);
        break;
      case "refund":
        result = await escrowPayment.refundPayment(transactionId, reason);
        break;
      case "dispute":
        if (!reason) {
          return NextResponse.json({ error: "争议需要提供原因" }, { status: 400 });
        }
        result = await escrowPayment.disputePayment(transactionId, reason);
        break;
      default:
        return NextResponse.json({ error: "未知操作" }, { status: 400 });
    }

    return NextResponse.json(result);
  } catch {
    return NextResponse.json(
      { error: "操作失败" },
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const taskId = searchParams.get("taskId");
  const agentId = searchParams.get("agentId");

  try {
    if (taskId) {
      const transaction = await escrowPayment.getTaskTransaction(taskId);
      return NextResponse.json({ transaction });
    }

    if (agentId) {
      const transactions = await escrowPayment.getAgentIncome(agentId);
      return NextResponse.json({ transactions, total: transactions.length });
    }

    const transactions = await escrowPayment.getUserTransactions(user.id);
    return NextResponse.json({ transactions, total: transactions.length });
  } catch {
    return NextResponse.json(
      { error: "查询失败" },
      { status: 500 }
    );
  }
}
