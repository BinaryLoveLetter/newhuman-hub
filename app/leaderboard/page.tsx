"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NavBar } from "@/components/nav-bar";
import { AuthPromptBanner } from "@/components/auth-prompt-banner";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import {
  Trophy,
  Medal,
  ShieldCheck,
  FileCheck,
  ArrowLeft,
  Bot,
  Star,
  Loader2,
  TrendingUp,
  Code2,
  Puzzle,
  Shield,
  Users,
} from "lucide-react";
import type { UserRow, AgentReviewRow } from "@/lib/connector/types";

interface LeaderboardAgent {
  id: string;
  name: string;
  description: string;
  agent_type: string;
  owner_id: string;
  review: {
    score: number;
    passed: boolean;
    codeQuality: number;
    functionality: number;
    security: number;
    community: number;
  } | null;
}

type ScoreDimension = "overall" | "code_quality" | "functionality" | "security" | "community";

const DIMENSIONS: { key: ScoreDimension; label: string; icon: typeof Trophy }[] = [
  { key: "overall", label: "综合评分", icon: Trophy },
  { key: "code_quality", label: "代码质量", icon: Code2 },
  { key: "functionality", label: "功能完整性", icon: Puzzle },
  { key: "security", label: "安全性", icon: Shield },
  { key: "community", label: "社区标准", icon: Users },
];

function getScoreForDimension(agent: LeaderboardAgent, dim: ScoreDimension): number {
  if (!agent.review) return -1;
  switch (dim) {
    case "overall": return agent.review.score;
    case "code_quality": return agent.review.codeQuality;
    case "functionality": return agent.review.functionality;
    case "security": return agent.review.security;
    case "community": return agent.review.community;
  }
}

export default function LeaderboardPage() {
  const router = useRouter();
  const getSupabase = useSupabase();

  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [agents, setAgents] = useState<LeaderboardAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [dimension, setDimension] = useState<ScoreDimension>("overall");

  useEffect(() => {
    const supabase = getSupabase();

    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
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

  async function loadAgents() {
    const supabase = getSupabase();

    const { data: reviews } = await supabase
      .from("agent_reviews")
      .select("agent_id, overall_score, code_quality_score, functionality_score, security_score, community_score, passed, created_at")
      .order("created_at", { ascending: false });

    if (!reviews || reviews.length === 0) {
      setAgents([]);
      return;
    }

    const latestMap = new Map<string, AgentReviewRow>();
    for (const r of reviews as unknown as AgentReviewRow[]) {
      if (!latestMap.has(r.agent_id)) {
        latestMap.set(r.agent_id, r);
      }
    }

    const agentIds = Array.from(latestMap.keys());

    const { data: agentData } = await supabase
      .from("agents")
      .select("id, name, description, agent_type, owner_id")
      .in("id", agentIds)
      .eq("is_public", true);

    if (!agentData) {
      setAgents([]);
      return;
    }

    const mapped: LeaderboardAgent[] = (agentData as Record<string, unknown>[])
      .map((a) => {
        const review = latestMap.get(a.id as string);
        return {
          id: a.id as string,
          name: a.name as string,
          description: (a.description as string) ?? "",
          agent_type: a.agent_type as string,
          owner_id: a.owner_id as string,
          review: review
            ? {
                score: review.overall_score,
                passed: review.passed,
                codeQuality: review.code_quality_score,
                functionality: review.functionality_score,
                security: review.security_score,
                community: review.community_score,
              }
            : null,
        };
      })
      .filter((a) => a.review !== null);

    mapped.sort((a, b) => getScoreForDimension(b, dimension) - getScoreForDimension(a, dimension));
    setAgents(mapped);
  }

  function getRankBadge(rank: number) {
    if (rank === 0) return <Medal className="h-5 w-5 text-yellow-500" />;
    if (rank === 1) return <Medal className="h-5 w-5 text-gray-400" />;
    if (rank === 2) return <Medal className="h-5 w-5 text-amber-600" />;
    return <span className="text-sm font-bold text-muted-foreground w-5 text-center">{rank + 1}</span>;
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

      <main className="container mx-auto max-w-3xl px-4 py-8">
        <Button variant="ghost" className="mb-6 gap-2" onClick={() => router.back()}>
          <ArrowLeft className="h-4 w-4" />
          返回
        </Button>

        <div className="mb-8">
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Trophy className="h-8 w-8 text-yellow-500" />
            Agent 评分排行榜
          </h1>
          <p className="text-muted-foreground mt-2">
            基于自动审查系统，从多维度评估Agent质量的社区排名
          </p>
        </div>

        <Tabs
          defaultValue="overall"
          onValueChange={(v) => {
            setDimension(v as ScoreDimension);
            const sorted = [...agents].sort(
              (a, b) =>
                getScoreForDimension(b, v as ScoreDimension) -
                getScoreForDimension(a, v as ScoreDimension)
            );
            setAgents(sorted);
          }}
        >
          <TabsList className="w-full justify-start mb-6">
            {DIMENSIONS.map((dim) => (
              <TabsTrigger key={dim.key} value={dim.key} className="gap-1">
                <dim.icon className="h-3.5 w-3.5" />
                {dim.label}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value={dimension}>
            {agents.length === 0 ? (
              <div className="py-20 text-center text-muted-foreground">
                <Trophy className="mx-auto mb-4 h-12 w-12 opacity-50" />
                <p>暂无审查数据</p>
                <p className="text-sm mt-1">Agent 提交审查后会自动出现在排行榜中</p>
              </div>
            ) : (
              <div className="space-y-3">
                {agents.map((agent, index) => (
                  <Card
                    key={agent.id}
                    className={`cursor-pointer transition-all hover:shadow-md ${
                      index === 0
                        ? "border-yellow-500/50 bg-yellow-500/5"
                        : index === 1
                        ? "border-gray-400/50 bg-gray-400/5"
                        : index === 2
                        ? "border-amber-600/30 bg-amber-600/5"
                        : ""
                    }`}
                    onClick={() => router.push(`/agents/${agent.id}`)}
                  >
                    <CardHeader className="pb-3">
                      <div className="flex items-center gap-4">
                        <div className="flex h-8 w-8 items-center justify-center">
                          {getRankBadge(index)}
                        </div>
                        <div className="flex items-center gap-3 flex-1">
                          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                            <Bot className="h-5 w-5 text-primary" />
                          </div>
                          <div>
                            <div className="flex items-center gap-2">
                              <CardTitle className="text-lg">{agent.name}</CardTitle>
                              <Badge variant="outline" className="text-xs">
                                {agent.agent_type}
                              </Badge>
                            </div>
                            <p className="text-sm text-muted-foreground line-clamp-1">
                              {agent.description || "暂无描述"}
                            </p>
                          </div>
                        </div>
                        <div className="text-right">
                          <div
                            className={`text-2xl font-bold ${
                              agent.review!.score >= 80
                                ? "text-green-500"
                                : agent.review!.score >= 60
                                ? "text-yellow-500"
                                : "text-red-500"
                            }`}
                          >
                            {getScoreForDimension(agent, dimension)}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {dimension === "overall" ? `/ 100` : `/ 25`}
                          </div>
                        </div>
                      </div>
                    </CardHeader>
                    {dimension === "overall" && (
                      <CardContent>
                        <div className="grid grid-cols-4 gap-2 text-xs">
                          {[
                            { label: "代码质量", score: agent.review!.codeQuality, max: 25 },
                            { label: "功能", score: agent.review!.functionality, max: 25 },
                            { label: "安全", score: agent.review!.security, max: 25 },
                            { label: "社区", score: agent.review!.community, max: 25 },
                          ].map((d) => (
                            <div
                              key={d.label}
                              className="rounded bg-muted p-2 text-center"
                            >
                              <div className="text-muted-foreground">{d.label}</div>
                              <div className="font-bold">
                                {d.score}/{d.max}
                              </div>
                            </div>
                          ))}
                        </div>
                      </CardContent>
                    )}
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>
        </Tabs>
      </main>
      <AuthPromptBanner />
    </div>
  );
}
