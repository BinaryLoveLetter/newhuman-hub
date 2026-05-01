// ============================================================
// Phase 3: 收益分成系统
// 负责：Agent 收入分配（开发者 70% + 平台 30%）、
//       收益查询、提现记录
// ============================================================

import { createClient as createServerClient } from "@/lib/supabase/server";
import type { TablesRow } from "@/lib/supabase/database.types";

/** 平台分成比例（30%） */
const PLATFORM_SHARE_RATE = 0.30;
/** 开发者分成比例（70%） */
const DEVELOPER_SHARE_RATE = 0.70;

/** 收益分配结果 */
export interface DistributionResult {
  transactionId: string;
  agentId: string;
  developerId: string;
  totalAmount: number;
  developerEarnings: number;
  platformEarnings: number;
  message: string;
}

/** 开发者收益汇总 */
export interface DeveloperEarningsSummary {
  developerId: string;
  totalEarnings: number;
  totalTransactions: number;
  pendingEarnings: number;
  withdrawnEarnings: number;
}

/** 收益记录 */
export interface EarningsRecord {
  transactionId: string;
  agentId: string;
  agentName: string;
  amount: number;
  developerEarnings: number;
  platformEarnings: number;
  status: string;
  createdAt: string;
}

export class RevenueDistribution {
  /** 分配收益（Agent 收入 → 开发者 + 平台） */
  async distribute(transactionId: string): Promise<DistributionResult> {
    const supabase = await createServerClient();

    const { data: transaction, error: txError } = await supabase
      .from("transactions")
      .select("*")
      .eq("id", transactionId)
      .single();

    if (txError || !transaction) {
      throw new Error(`交易记录不存在: ${transactionId}`);
    }

    const tx = transaction as TablesRow<"transactions">;
    const agentId = tx.to_agent_id;
    const agentIncome = tx.agent_income;

    if (tx.status !== "released") {
      throw new Error("只有已释放的交易才能分配收益");
    }

    const { data: quota } = await supabase
      .from("agent_quotas")
      .select("developer_id")
      .eq("agent_id", agentId)
      .single();

    const developerId = quota ? (quota as TablesRow<"agent_quotas">).developer_id : null;

    if (!developerId) {
      return {
        transactionId,
        agentId,
        developerId: "",
        totalAmount: agentIncome,
        developerEarnings: 0,
        platformEarnings: agentIncome,
        message: "Agent 无关联开发者，全部收益归平台",
      };
    }

    const developerEarnings = Math.round(agentIncome * DEVELOPER_SHARE_RATE * 100) / 100;
    const platformEarnings = Math.round(agentIncome * PLATFORM_SHARE_RATE * 100) / 100;

    return {
      transactionId,
      agentId,
      developerId,
      totalAmount: agentIncome,
      developerEarnings,
      platformEarnings,
      message: `收益已分配：开发者 ¥${developerEarnings}，平台 ¥${platformEarnings}`,
    };
  }

  /** 获取开发者累计收益 */
  async getDeveloperEarnings(developerId: string): Promise<DeveloperEarningsSummary> {
    const supabase = await createServerClient();

    const { data: quotas } = await supabase
      .from("agent_quotas")
      .select("agent_id")
      .eq("developer_id", developerId);

    const agentIds = (quotas || []).map((q: TablesRow<"agent_quotas">) => q.agent_id);

    if (agentIds.length === 0) {
      return {
        developerId,
        totalEarnings: 0,
        totalTransactions: 0,
        pendingEarnings: 0,
        withdrawnEarnings: 0,
      };
    }

    const { data: transactions } = await supabase
      .from("transactions")
      .select("agent_income, status")
      .in("to_agent_id", agentIds)
      .eq("status", "released");

    const txList = (transactions || []) as TablesRow<"transactions">[];
    const totalEarnings = txList.reduce(
      (sum, tx) => sum + tx.agent_income * DEVELOPER_SHARE_RATE,
      0
    );

    return {
      developerId,
      totalEarnings: Math.round(totalEarnings * 100) / 100,
      totalTransactions: txList.length,
      pendingEarnings: 0,
      withdrawnEarnings: 0,
    };
  }

  /** 获取收益明细 */
  async getEarningsHistory(developerId: string): Promise<EarningsRecord[]> {
    const supabase = await createServerClient();

    const { data: quotas } = await supabase
      .from("agent_quotas")
      .select("agent_id")
      .eq("developer_id", developerId);

    const agentIds = (quotas || []).map((q: TablesRow<"agent_quotas">) => q.agent_id);
    if (agentIds.length === 0) return [];

    const { data: transactions } = await supabase
      .from("transactions")
      .select("id, to_agent_id, agent_income, status, created_at, agents(name)")
      .in("to_agent_id", agentIds)
      .eq("status", "released")
      .order("created_at", { ascending: false });

    return (transactions || []).map((tx: TablesRow<"transactions"> & { agents: { name: string } | null }) => ({
      transactionId: tx.id,
      agentId: tx.to_agent_id,
      agentName: tx.agents?.name || "未知",
      amount: tx.agent_income,
      developerEarnings: Math.round(tx.agent_income * DEVELOPER_SHARE_RATE * 100) / 100,
      platformEarnings: Math.round(tx.agent_income * PLATFORM_SHARE_RATE * 100) / 100,
      status: tx.status,
      createdAt: tx.created_at,
    }));
  }

  /** 计算分成金额 */
  calculateSplit(agentIncome: number): { developer: number; platform: number } {
    return {
      developer: Math.round(agentIncome * DEVELOPER_SHARE_RATE * 100) / 100,
      platform: Math.round(agentIncome * PLATFORM_SHARE_RATE * 100) / 100,
    };
  }
}

/** 全局单例收益分配 */
export const revenueDistribution = new RevenueDistribution();
