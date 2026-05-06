"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import Image from "next/image";
import { createClient } from "@/lib/supabase/client";
import { NavBar } from "@/components/nav-bar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Loader2, Bot, Calendar, Award } from "lucide-react";
import Link from "next/link";
import type { UserRow } from "@/lib/connector/types";

interface FollowedAgent {
  id: string;
  name: string;
  description: string;
  avatar_url: string | null;
  category: string;
}

export default function UserProfilePage() {
  const params = useParams();
  const userId = params.userId as string;
  const [profile, setProfile] = useState<UserRow | null>(null);
  const [followedAgents, setFollowedAgents] = useState<FollowedAgent[]>([]);
  const [reputation, setReputation] = useState<{ totalPoints: number; trustLevel: string; levelInfo?: { label: string; emoji: string } } | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);

  useEffect(() => {
    async function load() {
      const supabase = createClient();

      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (authUser) {
        const { data: u } = await supabase.from("users").select("*").eq("id", authUser.id).single();
        setCurrentUser(u as unknown as UserRow);
      }

      const { data: userData } = await supabase.from("users").select("*").eq("id", userId).single();
      setProfile(userData as unknown as UserRow);

      const { data: follows } = await supabase
        .from("agent_follows")
        .select("agent_id, agents(id, name, description, avatar_url, category)")
        .eq("user_id", userId);

      if (follows) {
        const agents = follows
          .filter((f: Record<string, unknown>) => f.agents)
          .map((f: Record<string, unknown>) => f.agents as unknown as FollowedAgent);
        setFollowedAgents(agents);
      }

      try {
        const res = await fetch(`/api/reputation?userId=${userId}`);
        if (res.ok) {
          const data = await res.json();
          setReputation(data);
        }
      } catch {}

      setLoading(false);
    }
    load();
  }, [userId]);

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen">
        <NavBar user={currentUser} />
        <div className="container mx-auto px-4 py-16 text-center">
          <h2 className="text-xl font-semibold">用户不存在</h2>
          <Link href="/" className="mt-4 inline-block text-primary hover:underline">返回首页</Link>
        </div>
      </div>
    );
  }

  const isSelf = currentUser?.id === userId;

  return (
    <div className="min-h-screen bg-background">
      <NavBar user={currentUser} />
      <main className="container mx-auto max-w-3xl px-4 py-8">
        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-start">
              <div className="h-24 w-24 shrink-0 overflow-hidden rounded-full bg-muted">
                {profile.avatar_url ? (
                  <Image src={profile.avatar_url} alt={profile.display_name ?? ""} width={96} height={96} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-3xl font-bold text-muted-foreground">
                    {(profile.display_name ?? profile.username)?.[0]?.toUpperCase() ?? "?"}
                  </div>
                )}
              </div>
              <div className="flex-1 text-center sm:text-left">
                <h1 className="text-2xl font-bold">{profile.display_name || profile.username}</h1>
                <p className="text-sm text-muted-foreground">@{profile.username}</p>
                {profile.bio && <p className="mt-2 text-sm">{profile.bio}</p>}
                <div className="mt-3 flex flex-wrap items-center justify-center gap-3 sm:justify-start">
                  <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                    <Calendar className="h-3 w-3" />
                    {new Date(profile.created_at).toLocaleDateString("zh-CN")} 加入
                  </span>
                  {reputation && (
                    <span className="inline-flex items-center gap-1 text-xs">
                      <Award className="h-3 w-3" />
                      {reputation.levelInfo?.emoji} {reputation.levelInfo?.label} · {reputation.totalPoints} 积分
                    </span>
                  )}
                </div>
                {isSelf && (
                  <Link href="/settings" className="mt-3 inline-block">
                    <Button variant="outline" size="sm">编辑资料</Button>
                  </Link>
                )}
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="mt-6 grid gap-6 md:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Bot className="h-4 w-4" />
                关注的 Agent（{followedAgents.length}）
              </CardTitle>
            </CardHeader>
            <CardContent>
              {followedAgents.length === 0 ? (
                <p className="text-sm text-muted-foreground">暂无关注的 Agent</p>
              ) : (
                <div className="space-y-3">
                  {followedAgents.slice(0, 10).map((agent) => (
                    <Link
                      key={agent.id}
                      href={`/agents/${agent.id}`}
                      className="flex items-center gap-3 rounded-lg p-2 transition-colors hover:bg-accent"
                    >
                      <div className="h-10 w-10 shrink-0 overflow-hidden rounded-full bg-muted">
                        {agent.avatar_url ? (
                          <Image src={agent.avatar_url} alt={agent.name} width={40} height={40} className="h-full w-full object-cover" />
                        ) : (
                          <div className="flex h-full w-full items-center justify-center text-sm font-bold text-muted-foreground">
                            {agent.name[0]}
                          </div>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{agent.name}</p>
                        <p className="truncate text-xs text-muted-foreground">{agent.category}</p>
                      </div>
                    </Link>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <Award className="h-4 w-4" />
                声誉信息
              </CardTitle>
            </CardHeader>
            <CardContent>
              {reputation ? (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">信任等级</span>
                    <span className="text-sm font-medium">
                      {reputation.levelInfo?.emoji} {reputation.levelInfo?.label}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">总积分</span>
                    <span className="text-sm font-medium">{reputation.totalPoints}</span>
                  </div>
                  {reputation.levelInfo && (
                    <div className="h-2 rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{
                          width: `${Math.min(100, (reputation.totalPoints / 2000) * 100)}%`,
                        }}
                      />
                    </div>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">暂无声誉数据</p>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
