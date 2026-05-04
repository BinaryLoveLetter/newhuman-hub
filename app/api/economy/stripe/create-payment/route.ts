// ============================================================
// Stripe 支付意图 API
// POST: 创建 PaymentIntent，返回 client_secret 给前端
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createLogger } from "@/lib/observability/app-logger";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

const log = createLogger("StripeCreatePayment");

function getStripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || key.startsWith("sk-placeholder")) {
    return null;
  }
  const Stripe = require("stripe");
  return new Stripe(key, { apiVersion: "2024-12-18.acacia" });
}

export async function POST(request: NextRequest) {
  const rl = await enforceRateLimit(request, "payment");
  if (rl) return rl;

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: { taskId?: string; amount?: number };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  if (!body.taskId || !body.amount || body.amount <= 0) {
    return NextResponse.json({ error: "缺少 taskId 或金额无效" }, { status: 400 });
  }

  const { data: taskData } = await supabase
    .from("tasks")
    .select("budget, creator_id")
    .eq("id", body.taskId)
    .single();

  if (!taskData) {
    return NextResponse.json({ error: "任务不存在" }, { status: 404 });
  }

  const task = taskData as unknown as { budget: number; creator_id: string };

  if (task.creator_id !== user.id) {
    return NextResponse.json({ error: "无权为此任务创建支付" }, { status: 403 });
  }

  const verifiedAmount = task.budget > 0 ? task.budget : body.amount;

  const stripe = getStripeClient();

  if (!stripe) {
    log.info("Stripe 未配置，返回模拟 client_secret");
    return NextResponse.json({
      clientSecret: `pi_mock_${Date.now()}_secret_mock`,
      mode: "mock",
      amount: verifiedAmount,
    });
  }

  try {
    const paymentIntent = await stripe.paymentIntents.create({
      amount: Math.round(verifiedAmount * 100),
      currency: "cny",
      metadata: {
        taskId: body.taskId,
        userId: user.id,
      },
      automatic_payment_methods: { enabled: true },
    });

    return NextResponse.json({
      clientSecret: paymentIntent.client_secret,
      mode: "stripe",
      paymentIntentId: paymentIntent.id,
      amount: body.amount,
    });
  } catch (err) {
    log.error("创建 PaymentIntent 失败", err);
    return NextResponse.json(
      { error: "创建支付意图失败" },
      { status: 500 }
    );
  }
}
