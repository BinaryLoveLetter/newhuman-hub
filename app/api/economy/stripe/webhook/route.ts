// ============================================================
// Stripe Webhook 处理
// 接收 Stripe 回调：支付成功/失败/退款，更新交易状态
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { updateData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";
import { notifyPaymentSuccess, notifyPayoutReceived } from "@/lib/notification/send";

import { unavailable, validationError } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
const log = createLogger("StripeWebhook");

function getStripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || key.startsWith("sk-placeholder")) return null;
  const Stripe = require("stripe");
  return new Stripe(key, { apiVersion: "2024-12-18.acacia" });
}

function getWebhookSecret() {
  return process.env.STRIPE_WEBHOOK_SECRET ?? "";
}

export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");

  const stripe = getStripeClient();
  const webhookSecret = getWebhookSecret();

  if (!stripe || !webhookSecret || webhookSecret.startsWith("whsec-placeholder")) {
    log.warn("Stripe Webhook 未配置，拒绝处理");
    return unavailable("Stripe Webhook 未配置");
  }

  let event;
  try {
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (err) {
    log.error("Webhook 签名验证失败", err);
    return validationError("签名验证失败");
  }

  try {
    await handleEvent(event);
  } catch (err) {
    log.error("Webhook 处理失败", err);
    return handleApiError(err, request, undefined, "处理失败");
  }
  return NextResponse.json({ received: true });
}

async function handleEvent(event: { type: string; data: { object: Record<string, unknown> } }) {
  const supabase = await createClient();

  switch (event.type) {
    case "payment_intent.succeeded": {
      const pi = event.data.object;
      const metadata = (pi.metadata ?? {}) as Record<string, string>;
      const taskId = metadata["taskId"];
      const userId = metadata["userId"];

      if (taskId) {
        const { data: txData } = await supabase
          .from("transactions")
          .select("id, from_user_id, to_agent_id, amount, platform_fee")
          .eq("task_id", taskId)
          .eq("status", "escrow")
          .single();

        if (txData) {
          const tx = txData as { id: string; from_user_id: string; to_agent_id: string; amount: number; platform_fee: number };

          const piAmount = (pi.amount as number) / 100;
          if (Math.abs(piAmount - tx.amount) > 0.01) {
            log.error("Stripe 支付金额与数据库不一致", { piAmount, dbAmount: tx.amount, taskId });
            break;
          }

          await supabase
            .from("transactions")
            .update(updateData("transactions", { status: "funded", updated_at: new Date().toISOString() }))
            .eq("id", tx.id);

          if (userId) {
            notifyPaymentSuccess(userId, tx.amount, taskId)
              .catch(e => log.warn("支付通知失败", { error: e instanceof Error ? e.message : String(e) }));
          }

          const { data: agentData } = await supabase
            .from("agents")
            .select("owner_id")
            .eq("id", tx.to_agent_id)
            .single();

          if (agentData) {
            const payout = tx.amount - tx.platform_fee;
            notifyPayoutReceived((agentData as { owner_id: string }).owner_id, payout, taskId)
              .catch(e => log.warn("分成通知失败", { error: e instanceof Error ? e.message : String(e) }));
          }
        }
      }

      log.info("支付成功", { paymentIntentId: pi.id });
      break;
    }

    case "payment_intent.payment_failed": {
      const pi = event.data.object;
      log.warn("支付失败", { paymentIntentId: pi.id });
      break;
    }

    case "charge.refunded": {
      const charge = event.data.object;
      const paymentIntentId = charge.payment_intent as string;

      if (paymentIntentId) {
        const { data: txData } = await supabase
          .from("transactions")
          .select("id, status")
          .eq("stripe_payment_intent_id", paymentIntentId)
          .single();

        if (txData) {
          const tx = txData as { id: string; status: string };
          if (tx.status === "escrow" || tx.status === "funded" || tx.status === "disputed") {
            await supabase
              .from("transactions")
              .update(updateData("transactions", { status: "refunded", updated_at: new Date().toISOString() }))
              .eq("id", tx.id);
          }
        }
      }

      log.info("退款完成", { chargeId: charge.id });
      break;
    }

    default:
      log.info("未处理的 Webhook 事件", { type: event.type });
  }
}
