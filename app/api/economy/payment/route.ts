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

import { badRequest, forbidden, notFound, unauthorized, validationError } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return unauthorized();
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
    return validationError("请求体格式错误");
  }

  const { taskId, toAgentId, amount } = body;

  if (!taskId || !toAgentId || !amount) {
    return validationError("缺少必要参数: taskId, toAgentId, amount");
  }

  const { data: taskData } = await supabase
    .from("tasks")
    .select("budget, creator_id, status, accepted_agent_id")
    .eq("id", taskId)
    .single();

  if (!taskData) {
    return notFound("任务不存在");
  }

  const task = taskData as unknown as { budget: number; creator_id: string; status: string; accepted_agent_id: string | null };

  if (task.creator_id !== user.id) {
    return forbidden("只能为自己的任务创建托管");
  }

  if (task.status !== "in_progress" && task.status !== "open") {
    return badRequest("任务状态不支持创建托管");
  }

  if (task.accepted_agent_id !== toAgentId) {
    return badRequest("只能为承接任务的 Agent 创建托管");
  }

  const verifiedAmount = task.budget > 0 ? task.budget : amount;

  try {
    const result = await escrowPayment.createEscrow({
      taskId,
      fromUserId: user.id,
      toAgentId,
      amount: verifiedAmount,
    });

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, request, undefined, "创建托管失败");
  }
}

export async function PUT(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return unauthorized();
  }

  let body: {
    transactionId?: string;
    action?: "release" | "refund" | "dispute";
    reason?: string;
  };

  try {
    body = await request.json();
  } catch {
    return validationError("请求体格式错误");
  }

  const { transactionId, action, reason } = body;

  if (!transactionId || !action) {
    return validationError("缺少必要参数: transactionId, action");
  }

  try {
    const { data: txData } = await supabase
      .from("transactions")
      .select("from_user_id")
      .eq("id", transactionId)
      .single();

    if (!txData) {
      return notFound("交易不存在");
    }

    if ((txData as TablesRow<"transactions">).from_user_id !== user.id) {
      return forbidden("无权操作此交易");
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
          return badRequest("争议需要提供原因");
        }
        result = await escrowPayment.disputePayment(transactionId, reason);
        break;
      default:
        return badRequest("未知操作");
    }

    return NextResponse.json(result);
  } catch (err) {
    return handleApiError(err, request, undefined, "操作失败");
  }
}

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return unauthorized();
  }

  const { searchParams } = new URL(request.url);
  const taskId = searchParams.get("taskId");
  const agentId = searchParams.get("agentId");

  try {
    if (taskId) {
      const { data: taskData } = await supabase
        .from("tasks")
        .select("creator_id")
        .eq("id", taskId)
        .single();

      if (!taskData || (taskData as unknown as { creator_id: string }).creator_id !== user.id) {
        return forbidden("无权查看此任务交易");
      }

      const transaction = await escrowPayment.getTaskTransaction(taskId);
      return NextResponse.json({ transaction });
    }

    if (agentId) {
      const { data: agentData } = await supabase
        .from("agents")
        .select("owner_id")
        .eq("id", agentId)
        .single();

      if (!agentData || (agentData as unknown as { owner_id: string }).owner_id !== user.id) {
        return NextResponse.json({ error: "无权查看此 Agent 收入" }, { status: 403 });
      }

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
