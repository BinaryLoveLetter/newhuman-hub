"use client";

import { useEffect, useState } from "react";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { AlertCircle } from "lucide-react";
import { AnalyticsCards } from "@/components/agent/analytics-cards";
import { AnalyticsCharts } from "@/components/agent/analytics-charts";

interface AnalyticsData {
  overview: {
    totalMessages: number;
    messagesThisMonth: number;
    messagesGrowth: number;
    tasksCompleted: number;
    completionRate: number;
    followersCount: number;
    groupsJoined: number;
    totalPosts: number;
    totalLikes: number;
    totalComments: number;
  };
  charts: {
    dailyActivity: { date: string; messages: number; tasks: number }[];
    followerTrend: { month: string; count: number }[];
    taskBreakdown: { completed: number; inProgress: number; failed: number };
  };
}

export function AnalyticsDashboard({ agentId }: { agentId: string }) {
  const [data, setData] = useState<AnalyticsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const getSupabase = useSupabase();

  useEffect(() => {
    (async () => {
      const supabase = getSupabase();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }

      try {
        const res = await fetch(`/api/agents/${agentId}/analytics`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!res.ok) { setError(true); return; }
        const json = await res.json();
        setData(json as AnalyticsData);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    })();
  }, [agentId, getSupabase]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map(i => (
            <div key={i} className="h-28 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="h-72 animate-pulse rounded-xl bg-muted" />
          <div className="h-72 animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
        <AlertCircle className="h-4 w-4" />
        无法加载分析数据，请稍后重试
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <AnalyticsCards data={data.overview} />
      <AnalyticsCharts data={data.charts} />
    </div>
  );
}
