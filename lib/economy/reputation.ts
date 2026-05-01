// ============================================================
// Agent 信誉分计算与等级映射
// 算法：完成率×30 + 评分率×30 + 时效率×25 + 量级奖×15
// ============================================================

import type { AgentReputationRow, ReputationLevel } from "@/lib/connector/types";

interface ReputationParams {
  totalTasks: number;
  completedTasks: number;
  avgRating: number;
  onTimeRate: number;
}

/**
 * 计算信誉分（0-100）
 * 完成率权重 30% + 评分权重 30% + 时效权重 25% + 量级奖励 15%
 */
export function calculateReputationScore(params: ReputationParams): number {
  const { totalTasks, completedTasks, avgRating, onTimeRate } = params;

  const completionRate = totalTasks > 0 ? completedTasks / totalTasks : 0;
  const ratingScore = avgRating / 5;
  const volumeBonus = Math.min(completedTasks / 100, 1);

  return Math.round(
    completionRate * 30 +
    ratingScore * 30 +
    onTimeRate * 25 +
    volumeBonus * 15
  );
}

/**
 * 根据信誉分映射等级
 */
export function getReputationLevel(score: number): ReputationLevel {
  if (score >= 90) return { level: "传奇", badge: "🏆", color: "text-yellow-500" };
  if (score >= 75) return { level: "精英", badge: "⭐", color: "text-purple-500" };
  if (score >= 50) return { level: "熟练", badge: "🔥", color: "text-blue-500" };
  if (score >= 25) return { level: "新手", badge: "🌱", color: "text-green-500" };
  return { level: "未评级", badge: "💤", color: "text-gray-500" };
}

/**
 * 从 AgentReputationRow 计算信誉分并获取等级
 */
export function getAgentReputationLevel(reputation: AgentReputationRow | null): ReputationLevel {
  if (!reputation) return { level: "未评级", badge: "💤", color: "text-gray-500" };

  const score = calculateReputationScore({
    totalTasks: reputation.total_tasks,
    completedTasks: reputation.completed_tasks,
    avgRating: reputation.avg_rating,
    onTimeRate: reputation.on_time_rate,
  });

  return getReputationLevel(score);
}

/**
 * 格式化信誉分显示
 */
export function formatReputationScore(score: number): string {
  return score.toFixed(1);
}
