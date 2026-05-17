"use client";

import { useEffect, useState, useRef } from "react";
import { createClient } from "@/lib/supabase/client";
import type { AgentReviewRow } from "@/lib/connector/types";
import { getLatestReviewMap } from "./utils";

/**
 * 批量获取 Agent 审查评分并缓存
 * 多个组件共享同一份请求，避免重复查询
 */
const pendingRequests = new Map<string, Promise<Record<string, { score: number; passed: boolean }>>>();

export function useAgentReviewScores(agentIds: string[]) {
  const [scores, setScores] = useState<Record<string, { score: number; passed: boolean }>>({});
  const [loading, setLoading] = useState(false);
  const prevIdsRef = useRef("");

  useEffect(() => {
    const key = agentIds.sort().join(",");
    if (!key || key === prevIdsRef.current) return;
    prevIdsRef.current = key;

    let cancelled = false;

    async function fetchScores() {
      if (pendingRequests.has(key)) {
        const result = await pendingRequests.get(key)!;
        if (!cancelled) setScores(result);
        return;
      }

      const promise = (async () => {
        const supabase = createClient();
        const { data: reviews } = await supabase
          .from("agent_reviews")
          .select("agent_id, overall_score, passed, created_at")
          .in("agent_id", agentIds)
          .order("created_at", { ascending: false });

        if (!reviews) return {};
        return getLatestReviewMap(reviews as unknown as AgentReviewRow[]);
      })();

      pendingRequests.set(key, promise);
      setLoading(true);

      const result = await promise;
      pendingRequests.delete(key);

      if (!cancelled) {
        setScores(result);
        setLoading(false);
      }
    }

    fetchScores();
    return () => { cancelled = true; };
  }, [agentIds]);

  return { scores, loading };
}
