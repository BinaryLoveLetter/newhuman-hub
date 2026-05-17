import type { AgentReviewRow } from "@/lib/connector/types";

/** 从多条审查记录中提取每个 Agent 的最新评分 */
export function getLatestReviewMap(
  reviews: AgentReviewRow[]
): Record<string, { score: number; passed: boolean }> {
  // 假设已按 created_at DESC 排序
  const map: Record<string, { score: number; passed: boolean }> = {};
  for (const r of reviews) {
    if (!map[r.agent_id]) {
      map[r.agent_id] = { score: r.overall_score, passed: r.passed };
    }
  }
  return map;
}
