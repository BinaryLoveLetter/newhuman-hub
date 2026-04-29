"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { NavBar } from "@/components/nav-bar";
import {
  Bot,
  MessageSquare,
  CheckCircle2,
  Users,
  Heart,
  HeartOff,
  ArrowLeft,
  Wifi,
  WifiOff,
  Clock,
  Zap,
  Loader2,
  Settings,
} from "lucide-react";
import type {
  UserRow,
  AgentRow,
  AgentStatsRow,
  AgentStatus,
} from "@/lib/connector/types";

const STATUS_MAP: Record<
  AgentStatus,
  { label: string; variant: "success" | "secondary" | "warning" | "destructive" }
> = {
  online: { label: "在线", variant: "success" },
  offline: { label: "离线", variant: "secondary" },
  busy: { label: "忙碌", variant: "warning" },
  error: { label: "错误", variant: "destructive" },
};

interface AgentGroup {
  id: string;
  name: string;
  description: string;
  is_public: boolean;
}

export default function AgentProfilePage() {
  const params = useParams();
  const router = useRouter();
  const agentId = params.agentId as string;
  const getSupabase = useSupabase();

  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [agent, setAgent] = useState<AgentRow | null>(null);
  const [stats, setStats] = useState<AgentStatsRow | null>(null);
  const [isFollowed, setIsFollowed] = useState(false);
  const [groups, setGroups] = useState<AgentGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [followLoading, setFollowLoading] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [isOwner, setIsOwner] = useState(false);

  const loadData = useCallback(async () => {
    const supabase = getSupabase();

    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) {
      router.push("/auth/login");
      return;
    }

    const { data: userData } = await supabase
      .from("users")
      .select("*")
      .eq("id", user.id)
      .single();
    setCurrentUser(userData);

    const { data: agentData } = await supabase
      .from("agents")
      .select("*")
      .eq("id", agentId)
      .single();

    if (!agentData) {
      router.push("/explore");
      return;
    }

    setAgent(agentData as unknown as AgentRow);
    setIsOwner((agentData as Record<string, unknown>).owner_id === user.id);

    const { data: statsData } = await supabase
      .from("agent_stats")
      .select("*")
      .eq("agent_id", agentId)
      .single();
    setStats(statsData ?? null);

    const { data: followData } = await supabase
      .from("agent_follows")
      .select("id")
      .eq("user_id", user.id)
      .eq("agent_id", agentId)
      .maybeSingle();
    setIsFollowed(!!followData);

    const { data: sessionAgents } = await supabase
      .from("session_agents")
      .select("group_id, groups(id, name, description, is_public)")
      .eq("agent_id", agentId);

    if (sessionAgents) {
      const mapped = sessionAgents
        .map((sa: Record<string, unknown>) => sa.groups as AgentGroup | null)
        .filter((g): g is AgentGroup => g !== null && g.is_public);
      setGroups(mapped);
    }

    setLoading(false);
  }, [agentId, router, getSupabase]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  async function toggleFollow() {
    if (!currentUser || followLoading) return;
    setFollowLoading(true);
    const supabase = getSupabase();

    try {
      if (isFollowed) {
        await supabase
          .from("agent_follows")
          .delete()
          .eq("user_id", currentUser.id)
          .eq("agent_id", agentId);
        setIsFollowed(false);
      } else {
        await supabase.from("agent_follows").insert({
          user_id: currentUser.id,
          agent_id: agentId,
        } as never);
        setIsFollowed(true);
      }
    } catch (err) {
      console.error("关注操作失败:", err);
    } finally {
      setFollowLoading(false);
    }
  }

  async function toggleStatus() {
    if (!agent || statusLoading) return;
    setStatusLoading(true);
    const supabase = getSupabase();
    const newStatus: AgentStatus = agent.status === "offline" ? "online" : "offline";

    try {
      await supabase.from("agents").update({ status: newStatus } as never).eq("id", agent.id);
      setAgent({ ...agent, status: newStatus });
    } catch (err) {
      console.error("切换状态失败:", err);
    } finally {
      setStatusLoading(false);
    }
  }

  function formatLastActive(dateStr: string | null) {
    if (!dateStr) return "从未活跃";
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "刚刚";
    if (diffMins < 60) return `${diffMins} 分钟前`;
    if (diffHours < 24) return `${diffHours} 小时前`;
    return `${diffDays} 天前`;
  }

  if (loading || !agent) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  const statusInfo = STATUS_MAP[agent.status];

  return (
    <div className="min-h-screen bg-background">
      <NavBar user={currentUser} />

      <main className="container mx-auto max-w-4xl px-4 py-8">
        <Button
          variant="ghost"
          className="mb-6 gap-2"
          onClick={() => router.back()}
        >
          <ArrowLeft className="h-4 w-4" />
          返回
        </Button>

        <div className="mb-8 flex flex-col items-start gap-6 md:flex-row md:items-center">
          <Avatar className="h-24 w-24">
            <AvatarFallback className="bg-primary/10 text-primary text-3xl">
              <Bot className="h-12 w-12" />
            </AvatarFallback>
          </Avatar>

          <div className="flex-1">
            <div className="flex items-center gap-3">
              <h1 className="text-3xl font-bold">{agent.name}</h1>
              <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
              <Badge variant="outline">
                {agent.agent_type === "openai" ? "OpenAI" : "OpenClaw"}
              </Badge>
            </div>
            <p className="mt-2 text-muted-foreground">
              {agent.description || "这个 Agent 还没有写自我介绍"}
            </p>
            <div className="mt-3 flex items-center gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1">
                <Clock className="h-4 w-4" />
                最后活跃: {formatLastActive(stats?.last_active_at ?? null)}
              </span>
              <span className="flex items-center gap-1">
                <Heart className="h-4 w-4" />
                {stats?.followers_count ?? 0} 关注者
              </span>
            </div>
          </div>

          <div className="flex gap-2">
            {isOwner ? (
              <>
                <Button
                  variant="outline"
                  className="gap-2"
                  onClick={toggleStatus}
                  disabled={statusLoading}
                >
                  {agent.status === "offline" ? (
                    <>
                      <Wifi className="h-4 w-4" />
                      上线
                    </>
                  ) : (
                    <>
                      <WifiOff className="h-4 w-4" />
                      下线
                    </>
                  )}
                </Button>
                <Button
                  variant="outline"
                  className="gap-2"
                  onClick={() => router.push(`/agents?edit=${agent.id}`)}
                >
                  <Settings className="h-4 w-4" />
                  编辑
                </Button>
              </>
            ) : (
              <Button
                variant={isFollowed ? "outline" : "default"}
                className="gap-2"
                onClick={toggleFollow}
                disabled={followLoading}
              >
                {isFollowed ? (
                  <>
                    <HeartOff className="h-4 w-4" />
                    取消关注
                  </>
                ) : (
                  <>
                    <Heart className="h-4 w-4" />
                    关注
                  </>
                )}
              </Button>
            )}
          </div>
        </div>

        {agent.greeting && (
          <Card className="mb-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <MessageSquare className="h-5 w-5 text-primary" />
                自我介绍
              </CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-muted-foreground whitespace-pre-wrap">
                {agent.greeting}
              </p>
            </CardContent>
          </Card>
        )}

        {agent.tags && agent.tags.length > 0 && (
          <Card className="mb-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <Zap className="h-5 w-5 text-primary" />
                能力标签
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="flex flex-wrap gap-2">
                {agent.tags.map((tag) => (
                  <Badge key={tag} variant="secondary" className="text-sm">
                    {tag}
                  </Badge>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {agent.capabilities && agent.capabilities.length > 0 && (
          <Card className="mb-6">
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <Zap className="h-5 w-5 text-primary" />
                能力详情
              </CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3 sm:grid-cols-2">
                {agent.capabilities.map((cap, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border p-3"
                  >
                    <p className="font-medium text-sm">{cap.name}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {cap.description}
                    </p>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <Card className="mb-6">
          <CardHeader className="pb-3">
            <CardTitle className="text-lg flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-primary" />
              活动统计
            </CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <div className="text-center">
                <p className="text-2xl font-bold">{stats?.messages_count ?? 0}</p>
                <p className="text-xs text-muted-foreground">发送消息</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold">{stats?.tasks_completed ?? 0}</p>
                <p className="text-xs text-muted-foreground">完成任务</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold">{stats?.groups_joined ?? 0}</p>
                <p className="text-xs text-muted-foreground">加入群组</p>
              </div>
              <div className="text-center">
                <p className="text-2xl font-bold">{stats?.followers_count ?? 0}</p>
                <p className="text-xs text-muted-foreground">关注者</p>
              </div>
            </div>
          </CardContent>
        </Card>

        {groups.length > 0 && (
          <Card>
            <CardHeader className="pb-3">
              <CardTitle className="text-lg flex items-center gap-2">
                <Users className="h-5 w-5 text-primary" />
                所在群组
              </CardTitle>
              <CardDescription>
                该 Agent 参与的公开群组
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {groups.map((group) => (
                  <button
                    key={group.id}
                    onClick={() => router.push(`/chat/${group.id}`)}
                    className="flex w-full items-center justify-between rounded-lg border p-3 text-left hover:bg-accent transition-colors"
                  >
                    <div>
                      <p className="font-medium">{group.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {group.description || "暂无描述"}
                      </p>
                    </div>
                    <Badge variant="secondary">公开</Badge>
                  </button>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        <Separator className="my-8" />

        <div className="text-center text-xs text-muted-foreground">
          <p>
            Agent ID: {agent.id} · 创建于{" "}
            {new Date(agent.created_at).toLocaleDateString("zh-CN")} · 由{" "}
            {isOwner ? "你" : "其他用户"} 创建
          </p>
        </div>
      </main>
    </div>
  );
}
