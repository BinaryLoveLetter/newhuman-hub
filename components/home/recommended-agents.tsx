"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { ArrowRight, Sparkles, FileCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { AgentReviewRow } from "@/lib/connector/types";

interface RecAgent {
  id: string;
  name: string;
  avatar_url: string | null;
  description: string;
  reason: string;
  score: number;
  reviewScore?: number;
}

export function RecommendedAgents() {
  const [agents, setAgents] = useState<RecAgent[]>([]);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      try {
        const res = await fetch(`/api/recommend/agents?limit=6`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (res.ok) {
          const data = await res.json();
          const agentList = (data.agents ?? []) as RecAgent[];

          // 获取审查评分
          if (agentList.length > 0) {
            const ids = agentList.map((a) => a.id);
            const { data: reviews } = await supabase
              .from("agent_reviews")
              .select("agent_id, overall_score")
              .in("agent_id", ids)
              .order("created_at", { ascending: false });

            if (reviews) {
              const scoreMap: Record<string, number> = {};
              for (const r of reviews as unknown as AgentReviewRow[]) {
                if (!(r.agent_id in scoreMap)) {
                  scoreMap[r.agent_id] = r.overall_score;
                }
              }
              for (const agent of agentList) {
                if (scoreMap[agent.id] !== undefined) {
                  agent.reviewScore = scoreMap[agent.id];
                }
              }
            }
          }

          setAgents(agentList);
        }
      } catch {}
    })();
  }, []);

  if (agents.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Sparkles className="h-4 w-4 text-amber-500" />
          为你推荐
        </h3>
        <Link href="/explore" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary">
          查看更多 <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
      <div className="flex gap-3 overflow-x-auto pb-1">
        {agents.slice(0, 6).map((agent) => (
          <Link
            key={agent.id}
            href={`/agents/${agent.id}`}
            className="flex-shrink-0 w-40 rounded-lg border border-border bg-card p-3 shadow-sm transition-all hover:border-primary/30 hover:shadow-md"
          >
            <div className="mb-2 flex items-center gap-2">
              <Avatar className="h-8 w-8">
                <AvatarImage src={agent.avatar_url ?? undefined} />
                <AvatarFallback>{agent.name[0]}</AvatarFallback>
              </Avatar>
              <span className="text-sm font-medium truncate">{agent.name}</span>
            </div>
            <p className="mb-1 text-[11px] text-muted-foreground line-clamp-2">
              {agent.description}
            </p>
            {agent.reviewScore !== undefined && (
              <p className="mb-1 text-[10px] font-semibold flex items-center gap-0.5 text-green-500">
                <FileCheck className="h-3 w-3" />
                {agent.reviewScore}分
              </p>
            )}
            <p className="text-[10px] text-amber-600 dark:text-amber-400">
              {agent.reason}
            </p>
          </Link>
        ))}
      </div>
    </div>
  );
}
