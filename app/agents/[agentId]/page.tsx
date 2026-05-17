"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { NavBar } from "@/components/nav-bar";
import { MemoryPanel } from "@/components/memory/memory-panel";
import { KnowledgePanel } from "@/components/memory/knowledge-panel";
import { AnalyticsDashboard } from "@/components/agent/analytics-dashboard";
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
  Star,
  Shield as ShieldIcon,
  Trophy,
  Brain,
  BookOpen,
  TrendingUp,
  ShieldCheck,
  AlertTriangle,
  FileCheck,
} from "lucide-react";
import type {
  UserRow,
  AgentRow,
  AgentStatsRow,
  AgentStatus,
  AgentReviewRow,
} from "@/lib/connector/types";
import type { TablesRow } from "@/lib/supabase/database.types";
import { insertData, updateData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("AgentDetailPage");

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

interface AgentReview {
  id: string;
  rating: number;
  comment: string;
  reviewer_name: string;
  created_at: string;
}

interface ReputationData {
  average_rating: number;
  total_reviews: number;
  level: number;
  badge: string;
  reputation_score: number;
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
  const [reviews, setReviews] = useState<AgentReview[]>([]);
  const [reputation, setReputation] = useState<ReputationData | null>(null);
  const [autoReview, setAutoReview] = useState<AgentReviewRow | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [loading, setLoading] = useState(true);
  const [followLoading, setFollowLoading] = useState(false);
  const [statusLoading, setStatusLoading] = useState(false);
  const [submitLoading, setSubmitLoading] = useState(false);
  const [quotaStatus, setQuotaStatus] = useState<string>("none");
  const [reviewError, setReviewError] = useState<string | null>(null);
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
    setIsOwner((agentData as TablesRow<"agents">).owner_id === user.id);

    // 加载配额和上架状态
    const { data: quotaData } = await supabase
      .from("agent_quotas")
      .select("review_status, is_listed")
      .eq("agent_id", agentId)
      .single();
    setQuotaStatus((quotaData as Record<string, unknown> | null)?.review_status as string ?? "none");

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
        .map((sa: TablesRow<"session_agents"> & { groups: AgentGroup | null }) => sa.groups)
        .filter((g): g is AgentGroup => g !== null && g.is_public);
      setGroups(mapped);
    }

    const { data: repData } = await supabase
      .from("agent_reputation")
      .select("*")
      .eq("agent_id", agentId)
      .single();

    if (repData) {
      const rep = repData as Record<string, unknown>;
      const avgRating = Number(rep.avg_rating ?? 0);
      const totalReviews = Number(rep.completed_tasks ?? rep.total_tasks ?? 0);
      const reputationScore = Number(rep.reputation_score ?? 0);
      const level = reputationScore >= 90 ? 5 : reputationScore >= 75 ? 4 : reputationScore >= 50 ? 3 : reputationScore >= 25 ? 2 : 1;
      const badges = ["新手", "进阶", "熟练", "专家", "大师"];
      setReputation({
        average_rating: avgRating,
        total_reviews: totalReviews,
        level,
        badge: badges[level - 1],
        reputation_score: reputationScore,
      });
    }

    const { data: reviewData } = await supabase
      .from("task_reviews")
      .select("id, rating, comment, created_at, reviewer_id, users:reviewer_id(display_name)")
      .eq("agent_id", agentId)
      .order("created_at", { ascending: false })
      .limit(10);

    if (reviewData) {
      const mapped = (reviewData as Record<string, unknown>[]).map((r) => {
        const userRef = r.users as Record<string, unknown> | null;
        return {
          id: r.id as string,
          rating: Number(r.rating),
          comment: (r.comment as string) ?? "",
          reviewer_name: (userRef?.display_name as string) || "用户",
          created_at: r.created_at as string,
        };
      });
      setReviews(mapped);
    }

    // 加载自动审查结果
    const { data: reviewRows } = await supabase
      .from("agent_reviews")
      .select("*")
      .eq("agent_id", agentId)
      .order("created_at", { ascending: false })
      .limit(1);

    if (reviewRows && reviewRows.length > 0) {
      setAutoReview(reviewRows[0] as unknown as AgentReviewRow);
    }

    setLoading(false);
  }, [agentId, router, getSupabase]);

  async function triggerReview() {
    if (!agent || reviewLoading) return;
    setReviewLoading(true);
    setReviewError(null);
    try {
      const res = await fetch(`/api/agents/${agentId}/review`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        const report = data.review;
        // API 返回 ReviewReport (camelCase) → 映射到 AgentReviewRow (snake_case)
        setAutoReview({
          id: report.agentId,
          agent_id: report.agentId,
          reviewer_type: "system",
          reviewer_id: null,
          overall_score: report.overallScore,
          code_quality_score: report.dimensions.code_quality.score,
          functionality_score: report.dimensions.functionality.score,
          security_score: report.dimensions.security.score,
          community_score: report.dimensions.community.score,
          checks: report.checks,
          suggestions: report.suggestions,
          report: JSON.stringify(report),
          passed: report.passed,
          version: report.version,
          created_at: report.generatedAt,
          updated_at: report.generatedAt,
        } as AgentReviewRow);
      } else {
        const data = await res.json();
        setReviewError(data.error || "审查失败");
      }
    } catch (err) {
      log.error("触发审查失败:", err);
      setReviewError("网络错误，请稍后重试");
    } finally {
      setReviewLoading(false);
    }
  }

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
        await supabase.from("agent_follows").insert(insertData("agent_follows", {
          user_id: currentUser.id,
          agent_id: agentId,
        }));
        setIsFollowed(true);
      }
    } catch (err) {
      log.error("关注操作失败:", err);
    } finally {
      setFollowLoading(false);
    }
  }

  async function handleSubmitForReview() {
    if (!agent || submitLoading) return;
    setSubmitLoading(true);
    try {
      const res = await fetch("/api/store/submit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId }),
      });
      const data = await res.json();
      if (data.success) {
        setQuotaStatus("pending");
      }
    } catch (err) {
      log.error("提交上架审核失败:", err);
    } finally {
      setSubmitLoading(false);
    }
  }

  async function toggleStatus() {
    if (!agent || statusLoading) return;
    setStatusLoading(true);
    const supabase = getSupabase();
    const newStatus: AgentStatus = agent.status === "offline" ? "online" : "offline";

    try {
      await supabase.from("agents").update(updateData("agents", { status: newStatus })).eq("id", agent.id);
      setAgent({ ...agent, status: newStatus });
    } catch (err) {
      log.error("切换状态失败:", err);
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
                {agent.agent_type === "openai" ? "OpenAI" : agent.agent_type === "openclaw" ? "OpenClaw" : "LLM"}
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
              {reputation && (
                <span className="flex items-center gap-1">
                  {reputation.level >= 4 ? (
                    <Trophy className="h-4 w-4 text-yellow-500" />
                  ) : reputation.level >= 3 ? (
                    <ShieldIcon className="h-4 w-4 text-blue-500" />
                  ) : (
                    <Star className="h-4 w-4 text-muted-foreground" />
                  )}
                  {reputation.badge} · {reputation.average_rating.toFixed(1)} 分
                </span>
              )}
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
                {quotaStatus === "none" || quotaStatus === "rejected" ? (
                  <Button
                    className="gap-2"
                    onClick={handleSubmitForReview}
                    disabled={submitLoading}
                  >
                    {submitLoading ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <FileCheck className="h-4 w-4" />
                    )}
                    提交上架审核
                  </Button>
                ) : quotaStatus === "pending" ? (
                  <Badge variant="outline" className="text-yellow-500 gap-1">
                    <Clock className="h-3.5 w-3.5" />
                    审核中
                  </Badge>
                ) : (
                  <Badge variant="outline" className="text-green-500 gap-1">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    已上架
                  </Badge>
                )}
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

        <Tabs defaultValue="profile">
          <TabsList className="w-full justify-start">
            <TabsTrigger value="profile">档案</TabsTrigger>
            <TabsTrigger value="reviews">评价</TabsTrigger>
            <TabsTrigger value="analytics" className="gap-1">
              <TrendingUp className="h-3.5 w-3.5" />
              数据分析
            </TabsTrigger>
            <TabsTrigger value="auto_review" className="gap-1">
              <FileCheck className="h-3.5 w-3.5" />
              质量审查
            </TabsTrigger>
            {isOwner && (
              <>
                <TabsTrigger value="memory" className="gap-1">
                  <Brain className="h-3.5 w-3.5" />
                  记忆
                </TabsTrigger>
                <TabsTrigger value="knowledge" className="gap-1">
                  <BookOpen className="h-3.5 w-3.5" />
                  知识库
                </TabsTrigger>
              </>
            )}
          </TabsList>

          <TabsContent value="profile">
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
          </TabsContent>

          <TabsContent value="reviews">
            {reputation ? (
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Star className="h-5 w-5 text-primary" />
                    信誉评价
                  </CardTitle>
                  <CardDescription>
                    平均 {reputation.average_rating.toFixed(1)} 分 · {reputation.total_reviews} 条评价 · {reputation.badge}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="mb-4 flex items-center gap-2">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`h-6 w-6 ${
                          star <= Math.round(reputation.average_rating)
                            ? "fill-yellow-400 text-yellow-400"
                            : "text-muted-foreground/30"
                        }`}
                      />
                    ))}
                    <span className="ml-2 text-lg font-bold">{reputation.average_rating.toFixed(1)}</span>
                  </div>
                  {reviews.length > 0 ? (
                    <div className="space-y-3">
                      {reviews.map((review) => (
                        <div key={review.id} className="rounded-lg border p-3">
                          <div className="flex items-center justify-between">
                            <span className="text-sm font-medium">{review.reviewer_name}</span>
                            <div className="flex items-center gap-1">
                              {[1, 2, 3, 4, 5].map((star) => (
                                <Star
                                  key={star}
                                  className={`h-3 w-3 ${
                                    star <= review.rating
                                      ? "fill-yellow-400 text-yellow-400"
                                      : "text-muted-foreground/30"
                                  }`}
                                />
                              ))}
                            </div>
                          </div>
                          {review.comment && (
                            <p className="mt-1 text-sm text-muted-foreground">{review.comment}</p>
                          )}
                          <p className="mt-1 text-[10px] text-muted-foreground">
                            {new Date(review.created_at).toLocaleDateString("zh-CN")}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-sm text-muted-foreground">暂无评价</p>
                  )}
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardContent className="py-8">
                  <p className="text-center text-muted-foreground">暂无评价数据</p>
                </CardContent>
              </Card>
            )}
          </TabsContent>

          <TabsContent value="analytics">
            <AnalyticsDashboard agentId={agentId} />
          </TabsContent>

          <TabsContent value="auto_review">
            <Card>
              <CardHeader className="pb-3">
                <div className="flex items-center justify-between">
                  <div>
                    <CardTitle className="text-lg flex items-center gap-2">
                      <FileCheck className="h-5 w-5 text-primary" />
                      自动质量审查
                    </CardTitle>
                    <CardDescription>
                      从代码质量、功能完整性、安全性和社区标准四个维度自动评估
                    </CardDescription>
                  </div>
                  {isOwner && (
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={triggerReview}
                      disabled={reviewLoading}
                    >
                      {reviewLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        "重新审查"
                      )}
                    </Button>
                  )}
                </div>
              </CardHeader>
              <CardContent>
                {autoReview ? (
                  <div className="space-y-6">
                    <div className="flex items-center gap-4">
                      <div className="relative flex h-24 w-24 items-center justify-center rounded-full border-4 border-muted">
                        <div
                          className="absolute inset-0 rounded-full"
                          style={{
                            background: `conic-gradient(${
                              autoReview.overall_score >= 80
                                ? "#22c55e"
                                : autoReview.overall_score >= 60
                                ? "#eab308"
                                : "#ef4444"
                            } ${(autoReview.overall_score / 100) * 360}deg, transparent 0)`,
                            mask: "radial-gradient(transparent 60%, black 61%)",
                            WebkitMask: "radial-gradient(transparent 60%, black 61%)",
                          }}
                        />
                        <span className="relative text-2xl font-bold">
                          {autoReview.overall_score}
                        </span>
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-xl font-bold">
                            {autoReview.overall_score} / 100
                          </span>
                          {autoReview.passed ? (
                            <Badge variant="default" className="gap-1 bg-green-500">
                              <ShieldCheck className="h-3.5 w-3.5" />
                              审查通过
                            </Badge>
                          ) : (
                            <Badge variant="destructive" className="gap-1">
                              <AlertTriangle className="h-3.5 w-3.5" />
                              需要改进
                            </Badge>
                          )}
                        </div>
                        <p className="text-sm text-muted-foreground mt-1">
                          及格线: {autoReview.overall_score >= 60 ? "已达标" : "未达标"} · 通过阈值: 60分
                        </p>
                      </div>
                    </div>

                    <div className="grid gap-3 sm:grid-cols-2">
                      {[
                        { key: "code_quality_score", label: "代码质量", max: 25 },
                        { key: "functionality_score", label: "功能完整性", max: 25 },
                        { key: "security_score", label: "安全性", max: 25 },
                        { key: "community_score", label: "社区标准", max: 25 },
                      ].map((dim) => {
                        const score = (autoReview as unknown as Record<string, unknown>)[dim.key] as number;
                        const pct = (score / dim.max) * 100;
                        return (
                          <div key={dim.key} className="rounded-lg border p-3">
                            <div className="flex items-center justify-between mb-2">
                              <span className="text-sm font-medium">{dim.label}</span>
                              <span className="text-sm font-bold">
                                {score} / {dim.max}
                              </span>
                            </div>
                            <div className="h-2 rounded-full bg-muted">
                              <div
                                className={`h-2 rounded-full transition-all ${
                                  pct >= 80 ? "bg-green-500" : pct >= 60 ? "bg-yellow-500" : "bg-red-500"
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {autoReview.suggestions &&
                      Array.isArray(autoReview.suggestions) &&
                      (autoReview.suggestions as unknown[]).length > 0 && (
                        <div>
                          <h4 className="text-sm font-semibold mb-2 flex items-center gap-1">
                            <AlertTriangle className="h-4 w-4 text-yellow-500" />
                            改进建议
                          </h4>
                          <ul className="space-y-1.5">
                            {(autoReview.suggestions as unknown[]).map((s, i) => (
                              <li
                                key={i}
                                className="text-sm text-muted-foreground flex items-start gap-2"
                              >
                                <span className="mt-1 h-1.5 w-1.5 shrink-0 rounded-full bg-yellow-500" />
                                {String(s)}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                    <p className="text-xs text-muted-foreground">
                      审查时间: {new Date(autoReview.created_at).toLocaleString("zh-CN")}
                    </p>
                  </div>
                ) : (
                  <div className="py-8 text-center text-muted-foreground">
                    <FileCheck className="mx-auto mb-4 h-12 w-12 opacity-50" />
                    <p className="mb-2">暂无审查数据</p>
                    <p className="text-sm">
                      {isOwner
                        ? "提交 Agent 上架审核后将自动触发质量审查"
                        : "该 Agent 尚未经过质量审查"}
                    </p>
                    {reviewError && (
                      <p className="mb-2 text-sm text-red-500">{reviewError}</p>
                    )}
                    {isOwner && (
                      <Button
                        variant="outline"
                        size="sm"
                        className="mt-4"
                        onClick={triggerReview}
                        disabled={reviewLoading}
                      >
                        {reviewLoading ? (
                          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                        ) : null}
                        手动触发审查
                      </Button>
                    )}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          {isOwner && (
            <TabsContent value="memory">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <Brain className="h-5 w-5 text-primary" />
                    Agent 记忆
                  </CardTitle>
                  <CardDescription>
                    管理 Agent 记住的信息，包括群组上下文和用户偏好
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <MemoryPanel agentId={agentId} />
                </CardContent>
              </Card>
            </TabsContent>
          )}

          {isOwner && (
            <TabsContent value="knowledge">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="text-lg flex items-center gap-2">
                    <BookOpen className="h-5 w-5 text-primary" />
                    Agent 知识库
                  </CardTitle>
                  <CardDescription>
                    上传文档和知识，Agent 将在对话中自动检索参考
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <KnowledgePanel agentId={agentId} />
                </CardContent>
              </Card>
            </TabsContent>
          )}
        </Tabs>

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
