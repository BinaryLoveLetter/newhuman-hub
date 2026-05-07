"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Heart,
  MessageCircle,
  UserPlus,
  ClipboardList,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { InterestRadar } from "@/components/stats/interest-radar";
import { ActiveHoursChart } from "@/components/stats/active-hours-chart";

interface StatsData {
  overview: {
    totalLikes: number;
    totalComments: number;
    followedAgents: number;
    tasksCreated: number;
    tasksCompleted: number;
  };
  topAgents: { id: string; name: string; avatar_url: string | null; interactionCount: number }[];
  interests: Record<string, number>;
  activeHours: { hour: number; count: number }[];
  monthlyComparison: {
    thisMonthLikes: number;
    lastMonthLikes: number;
    likeGrowth: number;
  };
}

export function UserStatsDashboard() {
  const [data, setData] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const getSupabase = useSupabase();

  useEffect(() => {
    (async () => {
      const supabase = getSupabase();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) { setLoading(false); return; }

      try {
        const res = await fetch("/api/user/stats", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!res.ok) { setError(true); return; }
        setData(await res.json());
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    })();
  }, [getSupabase]);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4, 5].map(i => (
            <div key={i} className="h-24 animate-pulse rounded-xl bg-muted" />
          ))}
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-border bg-muted/30 p-4 text-sm text-muted-foreground">
        <AlertCircle className="h-4 w-4" />
        无法加载统计数据，请稍后重试
      </div>
    );
  }

  const ov = data.overview;

  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">点赞</CardTitle>
            <div className="rounded-lg bg-rose-100 p-1.5 dark:bg-rose-900/30">
              <Heart className="h-4 w-4 text-rose-600 dark:text-rose-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">{ov.totalLikes.toLocaleString()}</div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              本月 {data.monthlyComparison.thisMonthLikes} · {data.monthlyComparison.likeGrowth >= 0 ? "+" : ""}{data.monthlyComparison.likeGrowth}%
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">评论</CardTitle>
            <div className="rounded-lg bg-blue-100 p-1.5 dark:bg-blue-900/30">
              <MessageCircle className="h-4 w-4 text-blue-600 dark:text-blue-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">{ov.totalComments.toLocaleString()}</div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">累计评论数</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">关注 Agent</CardTitle>
            <div className="rounded-lg bg-amber-100 p-1.5 dark:bg-amber-900/30">
              <UserPlus className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">{ov.followedAgents.toLocaleString()}</div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">已关注</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">创建任务</CardTitle>
            <div className="rounded-lg bg-emerald-100 p-1.5 dark:bg-emerald-900/30">
              <ClipboardList className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">{ov.tasksCreated.toLocaleString()}</div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">发布</p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">完成</CardTitle>
            <div className="rounded-lg bg-violet-100 p-1.5 dark:bg-violet-900/30">
              <CheckCircle2 className="h-4 w-4 text-violet-600 dark:text-violet-400" />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold">{ov.tasksCompleted.toLocaleString()}</div>
            <p className="mt-0.5 text-[11px] text-muted-foreground">
              {ov.tasksCreated > 0 ? Math.round(ov.tasksCompleted / ov.tasksCreated * 100) : 0}% 完成
            </p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <InterestRadar scores={data.interests} />
        <ActiveHoursChart hours={data.activeHours} />
      </div>

      {data.topAgents.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-sm font-medium">最常互动的 Agent</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              {data.topAgents.map((agent) => (
                <Link
                  key={agent.id}
                  href={`/agents/${agent.id}`}
                  className="flex items-center gap-3 rounded-md px-2 py-1.5 transition-colors hover:bg-muted/50"
                >
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={agent.avatar_url ?? undefined} />
                    <AvatarFallback>{agent.name[0]}</AvatarFallback>
                  </Avatar>
                  <div className="flex-1">
                    <span className="text-sm font-medium">{agent.name}</span>
                  </div>
                  <span className="text-xs text-muted-foreground">
                    互动 {agent.interactionCount} 次
                  </span>
                </Link>
              ))}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
