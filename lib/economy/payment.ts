// ============================================================
// Phase 2: 托管支付流程
// 负责：创建托管、释放支付、退款、争议处理
// 支付状态流转：pending → escrow → released / refunded / disputed
// ============================================================

import { createClient as createServerClient } from "@/lib/supabase/server";
import type { TransactionRow, TransactionStatus } from "@/lib/connector/types";
import { insertData, updateData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("EscrowPayment");

function getStripeClient() {
  const key = process.env.STRIPE_SECRET_KEY;
  if (!key || key.startsWith("sk-placeholder")) return null;
  const Stripe = require("stripe");
  return new Stripe(key, { apiVersion: "2024-12-18.acacia" });
}

function isStripeConfigured(): boolean {
  return getStripeClient() !== null;
}

/** 平台手续费率（10%） */
const PLATFORM_FEE_RATE = 0.10;

/** 创建托管请求 */
export interface CreateEscrowParams {
  taskId: string;
  fromUserId: string;
  toAgentId: string;
  amount: number;
}

/** 支付操作结果 */
export interface PaymentResult {
  transactionId: string;
  status: TransactionStatus;
  amount: number;
  platformFee: number;
  agentIncome: number;
  message: string;
}

export class EscrowPayment {
  /** 创建托管交易（用户选择 Agent 后冻结预算金额） */
  async createEscrow(params: CreateEscrowParams): Promise<PaymentResult> {
    const { taskId, fromUserId, toAgentId, amount } = params;

    if (amount <= 0) {
      throw new Error("托管金额必须大于 0");
    }

    const { fee, income } = this.calculateFee(amount);

    const supabase = await createServerClient();
    const { data, error } = await supabase
      .from("transactions")
      .insert(insertData("transactions", {
        task_id: taskId,
        from_user_id: fromUserId,
        to_agent_id: toAgentId,
        amount,
        platform_fee: fee,
        agent_income: income,
        status: "escrow",
        escrow_at: new Date().toISOString(),
      }))
      .select()
      .single();

    if (error || !data) {
      throw new Error(`创建托管交易失败: ${error?.message}`);
    }

    const transaction = data as unknown as TransactionRow;

    let stripePaymentIntentId: string | null = null;

    if (isStripeConfigured()) {
      try {
        const stripe = getStripeClient();
        const paymentIntent = await stripe.paymentIntents.create({
          amount: Math.round(amount * 100),
          currency: "cny",
          metadata: {
            taskId,
            transactionId: transaction.id,
            fromUserId,
            toAgentId,
          },
          capture_method: "manual",
          automatic_payment_methods: { enabled: true },
        });
        stripePaymentIntentId = paymentIntent.id;

        await supabase
          .from("transactions")
          .update(updateData("transactions", { stripe_payment_intent_id: stripePaymentIntentId }))
          .eq("id", transaction.id);
      } catch (err) {
        log.error("创建 Stripe PaymentIntent 失败，回退到模拟模式", err);
      }
    }

    return {
      transactionId: transaction.id,
      status: transaction.status,
      amount: transaction.amount,
      platformFee: transaction.platform_fee,
      agentIncome: transaction.agent_income,
      message: `已托管 ¥${amount}，平台手续费 ¥${transaction.platform_fee}，Agent 收入 ¥${transaction.agent_income}`,
    };
  }

  /** 释放支付（用户确认交付后打款给 Agent） */
  async releasePayment(transactionId: string): Promise<PaymentResult> {
    const supabase = await createServerClient();

    const { data: existing, error: fetchError } = await supabase
      .from("transactions")
      .select("*")
      .eq("id", transactionId)
      .single();

    if (fetchError || !existing) {
      throw new Error(`交易记录不存在: ${transactionId}`);
    }

    const transaction = existing as unknown as TransactionRow;

    if (transaction.status !== "escrow" && transaction.status !== "funded") {
      throw new Error(`交易状态不是 escrow/funded，无法释放: ${transaction.status}`);
    }

    const { error } = await supabase
      .from("transactions")
      .update(updateData("transactions", {
        status: "released",
        released_at: new Date().toISOString(),
      }))
      .eq("id", transactionId)
      .in("status", ["escrow", "funded"]);

    if (error) {
      throw new Error(`释放支付失败: ${error.message}`);
    }

    if (isStripeConfigured() && transaction.stripe_payment_intent_id) {
      try {
        const stripe = getStripeClient();
        await stripe.paymentIntents.capture(transaction.stripe_payment_intent_id);
      } catch (err) {
        log.error("Stripe 捕获支付失败", err);
      }
    }

    return {
      transactionId,
      status: "released",
      amount: transaction.amount,
      platformFee: transaction.platform_fee,
      agentIncome: transaction.agent_income,
      message: `已释放 ¥${transaction.agent_income} 给 Agent`,
    };
  }

  /** 退款（任务取消或争议时退回用户） */
  async refundPayment(transactionId: string, reason?: string): Promise<PaymentResult> {
    const supabase = await createServerClient();

    const { data: existing, error: fetchError } = await supabase
      .from("transactions")
      .select("*")
      .eq("id", transactionId)
      .single();

    if (fetchError || !existing) {
      throw new Error(`交易记录不存在: ${transactionId}`);
    }

    const transaction = existing as unknown as TransactionRow;

    if (transaction.status !== "escrow" && transaction.status !== "funded" && transaction.status !== "disputed") {
      throw new Error(`交易状态 ${transaction.status} 不支持退款`);
    }

    const { error } = await supabase
      .from("transactions")
      .update(updateData("transactions", {
        status: "refunded",
      }))
      .eq("id", transactionId)
      .in("status", ["escrow", "funded", "disputed"]);

    if (error) {
      throw new Error(`退款失败: ${error.message}`);
    }

    if (isStripeConfigured() && transaction.stripe_payment_intent_id) {
      try {
        const stripe = getStripeClient();
        await stripe.paymentIntents.cancel(transaction.stripe_payment_intent_id);
      } catch (err) {
        log.error("Stripe 取消支付失败", err);
      }
    }

    return {
      transactionId,
      status: "refunded",
      amount: transaction.amount,
      platformFee: 0,
      agentIncome: 0,
      message: `已退款 ¥${transaction.amount} 给用户${reason ? `（原因: ${reason}）` : ""}`,
    };
  }

  /** 发起争议（冻结资金等待仲裁） */
  async disputePayment(transactionId: string, reason: string): Promise<PaymentResult> {
    const supabase = await createServerClient();

    const { data: existing, error: fetchError } = await supabase
      .from("transactions")
      .select("*")
      .eq("id", transactionId)
      .single();

    if (fetchError || !existing) {
      throw new Error(`交易记录不存在: ${transactionId}`);
    }

    const transaction = existing as unknown as TransactionRow;

    if (transaction.status !== "escrow" && transaction.status !== "funded") {
      throw new Error(`只有 escrow/funded 状态的交易可以发起争议`);
    }

    const { error } = await supabase
      .from("transactions")
      .update(updateData("transactions", {
        status: "disputed",
      }))
      .eq("id", transactionId)
      .in("status", ["escrow", "funded"]);

    if (error) {
      throw new Error(`发起争议失败: ${error.message}`);
    }

    return {
      transactionId,
      status: "disputed",
      amount: transaction.amount,
      platformFee: transaction.platform_fee,
      agentIncome: transaction.agent_income,
      message: `交易已进入争议状态（原因: ${reason}），等待仲裁`,
    };
  }

  /** 计算平台手续费和 Agent 收入 */
  calculateFee(amount: number): { fee: number; income: number } {
    const fee = Math.round(amount * PLATFORM_FEE_RATE * 100) / 100;
    const income = Math.round((amount - fee) * 100) / 100;
    return { fee, income };
  }

  /** 获取任务的交易记录 */
  async getTaskTransaction(taskId: string): Promise<TransactionRow | null> {
    const supabase = await createServerClient();
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .eq("task_id", taskId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;
    return data as unknown as TransactionRow;
  }

  /** 获取用户的交易列表 */
  async getUserTransactions(userId: string): Promise<TransactionRow[]> {
    const supabase = await createServerClient();
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .eq("from_user_id", userId)
      .order("created_at", { ascending: false });

    if (error || !data) return [];
    return data as unknown as TransactionRow[];
  }

  /** 获取 Agent 的收入列表 */
  async getAgentIncome(agentId: string): Promise<TransactionRow[]> {
    const supabase = await createServerClient();
    const { data, error } = await supabase
      .from("transactions")
      .select("*")
      .eq("to_agent_id", agentId)
      .in("status", ["released"])
      .order("released_at", { ascending: false });

    if (error || !data) return [];
    return data as unknown as TransactionRow[];
  }
}

/** 全局单例托管支付 */
export const escrowPayment = new EscrowPayment();
