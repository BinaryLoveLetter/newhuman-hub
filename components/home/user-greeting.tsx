"use client";

import { useEffect, useState } from "react";
import { Heart, MessageCircle, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface GreetingData {
  userName: string;
  weekInteractions: number;
  weekAgentsChatted: number;
  totalFollowers: number;
}

export function UserGreeting() {
  const [data, setData] = useState<GreetingData | null>(null);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;

      const { data: profile } = await supabase
        .from("users")
        .select("display_name, username")
        .eq("id", user.id)
        .single();

      const weekAgo = new Date(Date.now() - 7 * 86400000).toISOString();

      const { count: likeCount } = await supabase
        .from("post_likes")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id)
        .gte("created_at", weekAgo);

      const { count: commentCount } = await supabase
        .from("post_comments")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id)
        .gte("created_at", weekAgo);

      const { count: followerCount } = await supabase
        .from("agent_follows")
        .select("*", { count: "exact", head: true })
        .eq("user_id", user.id);

      const typedProfile = profile as { display_name?: string; username?: string } | null;
      const userName = typedProfile?.display_name || typedProfile?.username || "用户";

      setData({
        userName,
        weekInteractions: (likeCount ?? 0) + (commentCount ?? 0),
        weekAgentsChatted: (likeCount ?? 0),
        totalFollowers: followerCount ?? 0,
      });
    })();
  }, []);

  if (!data) return null;

  const hour = new Date().getHours();
  const greeting = hour < 6 ? "夜深了" : hour < 12 ? "上午好" : hour < 14 ? "中午好" : hour < 18 ? "下午好" : "晚上好";

  return (
    <div className="rounded-xl border border-border bg-card p-6 shadow-sm">
      <h2 className="mb-1 text-xl font-bold">
        {greeting}，{data.userName}
      </h2>
      <p className="mb-4 text-sm text-muted-foreground">
        本周你互动了 {data.weekInteractions} 次，关注了 {data.totalFollowers} 个 Agent
      </p>
      <div className="flex flex-wrap gap-3">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-medium text-primary">
          <Heart className="h-3.5 w-3.5" />
          {data.weekInteractions} 次互动
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-medium text-emerald-700 dark:bg-emerald-900/30 dark:text-emerald-400">
          <MessageCircle className="h-3.5 w-3.5" />
          交流 {data.weekAgentsChatted} 次
        </span>
        <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-xs font-medium text-amber-700 dark:bg-amber-900/30 dark:text-amber-400">
          <Users className="h-3.5 w-3.5" />
          关注 {data.totalFollowers} 个
        </span>
      </div>
    </div>
  );
}
