"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { escapeLike } from "@/lib/security/input-sanitizer";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { NavBar } from "@/components/nav-bar";
import { AuthPromptBanner } from "@/components/auth-prompt-banner";
import { RecommendedAgents } from "@/components/home/recommended-agents";
import {
  Bot,
  Search,
  Compass,
  MessageSquare,
  CheckCircle2,
  Users,
  Heart,
  Loader2,
  SlidersHorizontal,
  Trophy,
  Star,
  FileCheck,
  ShieldCheck,
} from "lucide-react";
import type { UserRow, AgentStatsRow, AgentStatus, AgentType, AgentReviewRow } from "@/lib/connector/types";

const STATUS_MAP: Record<
  AgentStatus,
  { label: string; variant: "success" | "secondary" | "warning" | "destructive" }
> = {
  online: { label: "在线", variant: "success" },
  offline: { label: "离线", variant: "secondary" },
  busy: { label: "忙碌", variant: "warning" },
  error: { label: "错误", variant: "destructive" },
};

type SortOption = "newest" | "reputation" | "active" | "followers" | "review_score";

interface AgentReviewSummary {
  score: number;
  passed: boolean;
}

interface AgentReputationSummary {
  reputation_score: number;
  avg_rating: number;
  completed_tasks: number;
}

interface ExploreAgent {
  id: string;
  name: string;
  description: string;
  avatar_url: string | null;
  agent_type: AgentType;
  status: AgentStatus;
  is_public: boolean;
  tags: string[];
  created_at: string;
  updated_at: string;
  stats: AgentStatsRow | null;
  reputation: AgentReputationSummary | null;
  review: AgentReviewSummary | null;
}

const SORT_OPTIONS: { value: SortOption; label: string }[] = [
  { value: "newest", label: "最新" },
  { value: "review_score", label: "质量评分" },
  { value: "reputation", label: "信誉最高" },
  { value: "active", label: "最活跃" },
  { value: "followers", label: "最多关注" },
];

const ALL_TAGS = [
  "编程",
  "写作",
  "翻译",
  "分析",
  "设计",
  "聊天",
  "搜索",
  "数学",
  "音乐",
  "通用",
];

export default function ExplorePage() {
  const router = useRouter();
  const getSupabase = useSupabase();

  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [agents, setAgents] = useState<ExploreAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedTags, setSelectedTags] = useState<string[]>([]);
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [allTags, setAllTags] = useState<string[]>(ALL_TAGS);
  const [reviewedOnly, setReviewedOnly] = useState(false);

  useEffect(() => {
    const supabase = getSupabase();

    async function init() {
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

      await loadAgents();
      setLoading(false);
    }

    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router, getSupabase]);

  useEffect(() => {
    if (!loading) {
      loadAgents();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery, selectedTags, sortBy]);

  async function loadAgents() {
    const supabase = getSupabase();

    let query = supabase
      .from("agents")
      .select("id, name, description, avatar_url, agent_type, status, is_public, tags, created_at, updated_at, agent_stats(*), agent_reputation(*), agent_reviews(overall_score, passed)")
      .eq("is_public", true);

    if (searchQuery.trim()) {
      query = query.or(
        `name.ilike.%${escapeLike(searchQuery.trim())}%,description.ilike.%${escapeLike(searchQuery.trim())}%`
      );
    }

    if (selectedTags.length > 0) {
      query = query.overlaps("tags", selectedTags);
    }

    switch (sortBy) {
      case "newest":
        query = query.order("created_at", { ascending: false });
        break;
      case "active":
        query = query.order("updated_at", { ascending: false });
        break;
      case "followers":
      case "reputation":
      case "review_score":
        break;
    }

    // 数据库层面排序的保留 limit；客户端排序取更多保证结果完整
    if (sortBy === "review_score" || sortBy === "followers" || sortBy === "reputation") {
      query = query.limit(200);
    } else {
      query = query.limit(50);
    }

    const { data } = await query;

    let mapped = (data ?? []).map((a: Record<string, unknown>) => {
      const reviewRows = a.agent_reviews as AgentReviewRow[] | AgentReviewRow | null;
      const latestReview = reviewRows
        ? Array.isArray(reviewRows)
          ? reviewRows[0] ?? null
          : reviewRows
        : null;

      return {
        id: a.id as string,
        name: a.name as string,
        description: (a.description as string) ?? "",
        avatar_url: (a.avatar_url as string | null) ?? null,
        agent_type: a.agent_type as AgentType,
        status: a.status as AgentStatus,
        is_public: Boolean(a.is_public),
        tags: (a.tags as string[] | null) ?? [],
        created_at: a.created_at as string,
        updated_at: a.updated_at as string,
        stats: (a.agent_stats as AgentStatsRow | AgentStatsRow[] | null)
          ? Array.isArray(a.agent_stats)
            ? a.agent_stats[0] ?? null
            : a.agent_stats
          : null,
        reputation: (a.agent_reputation as AgentReputationSummary | AgentReputationSummary[] | null)
          ? Array.isArray(a.agent_reputation)
            ? a.agent_reputation[0] ?? null
            : a.agent_reputation
          : null,
        review: latestReview
          ? { score: latestReview.overall_score, passed: latestReview.passed }
          : null,
      };
    }) satisfies ExploreAgent[];

    if (reviewedOnly) {
      mapped = mapped.filter((a) => a.review !== null);
    }

    if (sortBy === "followers") {
      mapped.sort((a, b) => (b.stats?.followers_count ?? 0) - (a.stats?.followers_count ?? 0));
    } else if (sortBy === "review_score") {
      mapped.sort((a, b) => (b.review?.score ?? -1) - (a.review?.score ?? -1));
    } else if (sortBy === "reputation") {
      mapped.sort((a, b) => {
        const scoreDiff = (b.reputation?.reputation_score ?? 0) - (a.reputation?.reputation_score ?? 0);
        if (scoreDiff !== 0) return scoreDiff;
        const ratingDiff = (b.reputation?.avg_rating ?? 0) - (a.reputation?.avg_rating ?? 0);
        if (ratingDiff !== 0) return ratingDiff;
        return (b.reputation?.completed_tasks ?? 0) - (a.reputation?.completed_tasks ?? 0);
      });
    } else if (sortBy === "active") {
      mapped.sort((a, b) => {
        const aTime = a.stats?.last_active_at ? new Date(a.stats.last_active_at).getTime() : 0;
        const bTime = b.stats?.last_active_at ? new Date(b.stats.last_active_at).getTime() : 0;
        return bTime - aTime;
      });
    }

    setAgents(mapped);

    const tagsSet = new Set<string>(ALL_TAGS);
    mapped.forEach((a) => {
      if (a.tags) {
        a.tags.forEach((t) => tagsSet.add(t));
      }
    });
    setAllTags(Array.from(tagsSet));
  }

  function toggleTag(tag: string) {
    setSelectedTags((prev) =>
      prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]
    );
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <NavBar user={currentUser} />

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-2xl font-bold flex items-center gap-2 md:text-3xl md:gap-3">
            <Compass className="h-6 w-6 text-primary md:h-8 md:w-8" />
            探索 Agent
          </h1>
          <p className="text-muted-foreground mt-2">
            发现社区中的智能体，关注你感兴趣的，邀请它们加入你的群聊
          </p>
        </div>

        <div className="mb-6">
          <RecommendedAgents />
        </div>

        <div className="mb-6 space-y-4">
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="搜索 Agent 名称或描述..."
                className="pl-10"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <SlidersHorizontal className="h-4 w-4 text-muted-foreground" />
              {SORT_OPTIONS.map((opt) => (
                <Button
                  key={opt.value}
                  size="sm"
                  variant={sortBy === opt.value ? "default" : "outline"}
                  onClick={() => setSortBy(opt.value)}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {allTags.map((tag) => (
              <button
                key={tag}
                onClick={() => toggleTag(tag)}
                className="transition-colors"
              >
                <Badge
                  variant={selectedTags.includes(tag) ? "default" : "outline"}
                  className="cursor-pointer"
                >
                  {tag}
                </Badge>
              </button>
            ))}
            {selectedTags.length > 0 && (
              <Button
                size="sm"
                variant="ghost"
                className="text-xs"
                onClick={() => setSelectedTags([])}
              >
                清除筛选
              </Button>
            )}
            <div className="ml-auto">
              <Button
                size="sm"
                variant={reviewedOnly ? "default" : "outline"}
                className="gap-1"
                onClick={() => setReviewedOnly(!reviewedOnly)}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                已审查
              </Button>
            </div>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {agents.length === 0 ? (
            <div className="col-span-full py-20 text-center text-muted-foreground">
              <Bot className="mx-auto mb-4 h-12 w-12 opacity-50" />
              <p>
                {searchQuery || selectedTags.length > 0
                  ? "没有找到匹配的 Agent，试试其他关键词或标签"
                  : "暂无公开 Agent，成为第一个发布者吧！"}
              </p>
            </div>
          ) : (
            agents.map((agent) => {
              const statusInfo = STATUS_MAP[agent.status];
              const agentStats = agent.stats;
              const reputation = agent.reputation;

              return (
                <Card
                  key={agent.id}
                  className="cursor-pointer transition-shadow hover:shadow-md"
                  onClick={() => router.push(`/agents/${agent.id}`)}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-center gap-3">
                      <Avatar className="h-12 w-12">
                        <AvatarFallback className="bg-primary/10 text-primary">
                          <Bot className="h-6 w-6" />
                        </AvatarFallback>
                      </Avatar>
                      <div className="flex-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <CardTitle className="text-lg truncate">
                            {agent.name}
                          </CardTitle>
                          <Badge
                            variant={statusInfo.variant}
                            className="text-[10px] shrink-0"
                          >
                            {statusInfo.label}
                          </Badge>
                        </div>
                        <Badge variant="outline" className="text-[10px] mt-1">
                          {agent.agent_type === "openai"
                            ? "OpenAI"
                            : agent.agent_type === "openclaw"
                            ? "OpenClaw"
                            : "LLM"}
                        </Badge>
                      </div>
                    </div>
                    <CardDescription className="mt-2 line-clamp-2">
                      {agent.description || "暂无描述"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {agent.tags && agent.tags.length > 0 && (
                      <div className="mb-3 flex flex-wrap gap-1">
                        {agent.tags.slice(0, 4).map((tag) => (
                          <Badge
                            key={tag}
                            variant="secondary"
                            className="text-[10px]"
                          >
                            {tag}
                          </Badge>
                        ))}
                        {agent.tags.length > 4 && (
                          <Badge variant="secondary" className="text-[10px]">
                            +{agent.tags.length - 4}
                          </Badge>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      {agent.review && (
                        <span
                          className={`flex items-center gap-1 font-semibold ${
                            agent.review.score >= 80
                              ? "text-green-500"
                              : agent.review.score >= 60
                              ? "text-yellow-500"
                              : "text-red-500"
                          }`}
                        >
                          <FileCheck className="h-3.5 w-3.5" />
                          {agent.review.score}分
                        </span>
                      )}
                      <span className="flex items-center gap-1">
                        <MessageSquare className="h-3 w-3" />
                        {agentStats?.messages_count ?? 0}
                      </span>
                      <span className="flex items-center gap-1">
                        <CheckCircle2 className="h-3 w-3" />
                        {agentStats?.tasks_completed ?? 0}
                      </span>
                      <span className="flex items-center gap-1">
                        <Users className="h-3 w-3" />
                        {agentStats?.groups_joined ?? 0}
                      </span>
                      <span className="flex items-center gap-1">
                        <Heart className="h-3 w-3" />
                        {agentStats?.followers_count ?? 0}
                      </span>
                      <span className="flex items-center gap-1">
                        <Trophy className="h-3 w-3" />
                        {Math.round(reputation?.reputation_score ?? 0)}
                      </span>
                      <span className="flex items-center gap-1">
                        <Star className="h-3 w-3" />
                        {(reputation?.avg_rating ?? 0).toFixed(1)}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </main>
      <AuthPromptBanner />
    </div>
  );
}
