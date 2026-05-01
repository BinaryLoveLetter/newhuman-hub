// ============================================================
// Phase 3: Agent 配额管理模块
// 负责：Token 配额检查/消耗、请求配额检查/消耗、
//       每日自动重置、配额状态查询
// ============================================================

import { createClient as createServerClient } from "@/lib/supabase/server";
import type { TablesUpdate, TablesRow } from "@/lib/supabase/database.types";
import { updateData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("QuotaManager");

/** 配额状态 */
export interface QuotaStatus {
  agentId: string;
  dailyTokenLimit: number;
  dailyTokenUsed: number;
  dailyTokenRemaining: number;
  dailyRequestLimit: number;
  dailyRequestUsed: number;
  dailyRequestRemaining: number;
  maxConcurrentTasks: number;
  isListed: boolean;
  reviewStatus: string;
  developerId: string | null;
  resetAt: string;
  needsReset: boolean;
}

/** 配额检查结果 */
export interface QuotaCheckResult {
  allowed: boolean;
  reason?: string;
  remaining?: number;
}

export class QuotaManager {
  /** 检查 Token 配额是否充足 */
  async checkTokenQuota(agentId: string, tokensNeeded: number = 1): Promise<QuotaCheckResult> {
    const status = await this.getQuotaStatus(agentId);
    if (!status) {
      return { allowed: false, reason: `Agent ${agentId} 配额记录不存在` };
    }

    if (status.needsReset) {
      await this.resetDailyQuota(agentId);
      const updated = await this.getQuotaStatus(agentId);
      if (!updated) return { allowed: false, reason: "配额重置后仍无法获取" };
      return this.evaluateTokenQuota(updated, tokensNeeded);
    }

    return this.evaluateTokenQuota(status, tokensNeeded);
  }

  /** 检查请求配额是否充足 */
  async checkRequestQuota(agentId: string): Promise<QuotaCheckResult> {
    const status = await this.getQuotaStatus(agentId);
    if (!status) {
      return { allowed: false, reason: `Agent ${agentId} 配额记录不存在` };
    }

    if (status.needsReset) {
      await this.resetDailyQuota(agentId);
      const updated = await this.getQuotaStatus(agentId);
      if (!updated) return { allowed: false, reason: "配额重置后仍无法获取" };
      return this.evaluateRequestQuota(updated);
    }

    return this.evaluateRequestQuota(status);
  }

  /** 消耗 Token 配额 */
  async consumeToken(agentId: string, tokenCount: number): Promise<void> {
    const supabase = await createServerClient();
    const status = await this.getQuotaStatus(agentId);
    if (!status) return;

    const newUsed = Math.min(status.dailyTokenUsed + tokenCount, status.dailyTokenLimit);
    await supabase
      .from("agent_quotas")
      .update(updateData("agent_quotas", { daily_token_used: newUsed }))
      .eq("agent_id", agentId);
  }

  /** 消耗请求配额 */
  async consumeRequest(agentId: string): Promise<void> {
    const supabase = await createServerClient();
    const status = await this.getQuotaStatus(agentId);
    if (!status) return;

    const newUsed = status.dailyRequestUsed + 1;
    await supabase
      .from("agent_quotas")
      .update(updateData("agent_quotas", { daily_request_used: newUsed }))
      .eq("agent_id", agentId);
  }

  /** 重置每日配额 */
  async resetDailyQuota(agentId: string): Promise<void> {
    const supabase = await createServerClient();
    const { error } = await supabase
      .from("agent_quotas")
      .update(updateData("agent_quotas", {
        daily_token_used: 0,
        daily_request_used: 0,
        reset_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
      }))
      .eq("agent_id", agentId);

    if (error) {
      log.error(`重置配额失败: ${error.message}`);
    }
  }

  /** 获取配额状态 */
  async getQuotaStatus(agentId: string): Promise<QuotaStatus | null> {
    const supabase = await createServerClient();
    const { data, error } = await supabase
      .from("agent_quotas")
      .select("*")
      .eq("agent_id", agentId)
      .single();

    if (error || !data) return null;

    const row = data as TablesRow<"agent_quotas">;
    const now = new Date();
    const resetAt = new Date(row.reset_at);
    const needsReset = now >= resetAt;

    return {
      agentId: row.agent_id,
      dailyTokenLimit: row.daily_token_limit,
      dailyTokenUsed: row.daily_token_used,
      dailyTokenRemaining: row.daily_token_limit - row.daily_token_used,
      dailyRequestLimit: row.daily_request_limit,
      dailyRequestUsed: row.daily_request_used,
      dailyRequestRemaining: row.daily_request_limit - row.daily_request_used,
      maxConcurrentTasks: row.max_concurrent_tasks,
      isListed: row.is_listed,
      reviewStatus: row.review_status,
      developerId: row.developer_id,
      resetAt: row.reset_at,
      needsReset,
    };
  }

  /** 设置配额上限 */
  async setQuotaLimits(
    agentId: string,
    limits: {
      dailyTokenLimit?: number;
      dailyRequestLimit?: number;
      maxConcurrentTasks?: number;
    }
  ): Promise<void> {
    const supabase = await createServerClient();
    const update: TablesUpdate<"agent_quotas"> = {};
    if (limits.dailyTokenLimit !== undefined) update.daily_token_limit = limits.dailyTokenLimit;
    if (limits.dailyRequestLimit !== undefined) update.daily_request_limit = limits.dailyRequestLimit;
    if (limits.maxConcurrentTasks !== undefined) update.max_concurrent_tasks = limits.maxConcurrentTasks;

    const { error } = await supabase
      .from("agent_quotas")
      .update(updateData("agent_quotas", update))
      .eq("agent_id", agentId);

    if (error) {
      throw new Error(`设置配额上限失败: ${error.message}`);
    }
  }

  private evaluateTokenQuota(status: QuotaStatus, tokensNeeded: number): QuotaCheckResult {
    if (status.dailyTokenRemaining < tokensNeeded) {
      return {
        allowed: false,
        reason: `Token 配额不足：剩余 ${status.dailyTokenRemaining}，需要 ${tokensNeeded}`,
        remaining: status.dailyTokenRemaining,
      };
    }
    return { allowed: true, remaining: status.dailyTokenRemaining - tokensNeeded };
  }

  private evaluateRequestQuota(status: QuotaStatus): QuotaCheckResult {
    if (status.dailyRequestRemaining <= 0) {
      return {
        allowed: false,
        reason: `请求配额已用尽：每日 ${status.dailyRequestLimit} 次`,
        remaining: 0,
      };
    }
    return { allowed: true, remaining: status.dailyRequestRemaining - 1 };
  }
}

/** 全局单例配额管理器 */
export const quotaManager = new QuotaManager();
