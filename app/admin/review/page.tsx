"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NavBar } from "@/components/nav-bar";
import { Shield, CheckCircle2, XCircle, Clock, Loader2, Bot, FileCheck } from "lucide-react";
import type { UserRow, AgentReviewRow } from "@/lib/connector/types";
import { getLatestReviewMap } from "@/lib/review";

const STATUS_MAP: Record<string, { label: string; color: string; icon: typeof Clock }> = {
  none: { label: "未提交", color: "text-gray-500", icon: Clock },
  pending: { label: "待审核", color: "text-yellow-500", icon: Clock },
  approved: { label: "已通过", color: "text-green-500", icon: CheckCircle2 },
  rejected: { label: "已拒绝", color: "text-red-500", icon: XCircle },
};

interface ReviewItem {
  agent_id: string;
  review_status: string;
  is_listed: boolean;
  agents: {
    id: string;
    name: string;
    description: string;
    agent_type: string;
    owner_id: string;
  } | null;
}

export default function AdminReviewPage() {
  const router = useRouter();
  const getSupabase = useSupabase();

  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [autoReviewScores, setAutoReviewScores] = useState<Record<string, { score: number; passed: boolean }>>({});
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);
  const [filter, setFilter] = useState("pending");

  const loadReviews = useCallback(async (status?: string) => {
    try {
      const params = new URLSearchParams();
      if (status) params.set("status", status);
      const res = await fetch(`/api/store/review?${params.toString()}`);
      const data = await res.json();
      const items = (data.reviews ?? []) as ReviewItem[];
      setReviews(items);

      // 批量获取自动审查分数
      if (items.length > 0) {
        const supabase = getSupabase();
        const agentIds = items.map((i) => i.agent_id);
        const { data: reviewRows } = await supabase
          .from("agent_reviews")
          .select("agent_id, overall_score, passed")
          .in("agent_id", agentIds)
          .order("created_at", { ascending: false });

        if (reviewRows) {
          setAutoReviewScores(getLatestReviewMap(reviewRows as unknown as AgentReviewRow[]));
        }
      }
    } catch {
      setReviews([]);
    }
  }, [getSupabase]);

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
      const typedUser = userData as unknown as UserRow | null;
      setCurrentUser(typedUser);

      if (typedUser?.role !== "admin") {
        router.push("/");
        return;
      }

      await loadReviews("pending");
      setLoading(false);
    }

    init();
  }, [router, getSupabase, loadReviews]);

  async function handleReview(agentId: string, action: "approve" | "reject") {
    setProcessing(agentId);
    try {
      const res = await fetch("/api/store/review", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId, action }),
      });
      const data = await res.json();
      if (data.success) {
        await loadReviews(filter);
      }
    } catch (err) {
      // ignore — API handles the error and returns HTTP status
      void err;
    } finally {
      setProcessing(null);
    }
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
          <h1 className="text-3xl font-bold flex items-center gap-2">
            <Shield className="h-8 w-8" />
            Agent 审核管理
          </h1>
          <p className="text-muted-foreground">审核 Agent 上架申请，确保平台安全</p>
        </div>

        <div className="mb-6 flex gap-2">
          {Object.entries(STATUS_MAP).map(([key, val]) => (
            <Button
              key={key}
              variant={filter === key ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setFilter(key);
                loadReviews(key);
              }}
            >
              {val.label}
            </Button>
          ))}
        </div>

        <div className="space-y-4">
          {reviews.length === 0 ? (
            <div className="py-20 text-center text-muted-foreground">
              <Shield className="mx-auto mb-4 h-12 w-12 opacity-50" />
              <p>暂无{STATUS_MAP[filter]?.label || ""}审核项</p>
            </div>
          ) : (
            reviews.map((item) => {
              const agent = item.agents;
              if (!agent) return null;
              const statusInfo = STATUS_MAP[item.review_status] || STATUS_MAP.none;
              const StatusIcon = statusInfo.icon;

              return (
                <Card key={item.agent_id}>
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                          <Bot className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <CardTitle className="text-lg">{agent.name}</CardTitle>
                          <p className="text-sm text-muted-foreground">
                            {agent.description || "暂无描述"} · {agent.agent_type}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        {autoReviewScores[item.agent_id] && (
                          <div className="flex items-center gap-1.5">
                            <FileCheck className="h-4 w-4 text-blue-500" />
                            <span
                              className={`text-sm font-bold ${
                                autoReviewScores[item.agent_id].score >= 80
                                  ? "text-green-500"
                                  : autoReviewScores[item.agent_id].score >= 60
                                  ? "text-yellow-500"
                                  : "text-red-500"
                              }`}
                            >
                              {autoReviewScores[item.agent_id].score}分
                            </span>
                          </div>
                        )}
                        <div className={`flex items-center gap-1.5 ${statusInfo.color}`}>
                          <StatusIcon className="h-4 w-4" />
                          <span className="text-sm">{statusInfo.label}</span>
                        </div>
                      </div>
                    </div>
                  </CardHeader>
                  {item.review_status === "pending" && (
                    <CardContent>
                      {autoReviewScores[item.agent_id] && (
                        <div className="mb-3">
                          <div className="flex items-center gap-2 text-sm">
                            <span className="text-muted-foreground">自动审查得分:</span>
                            <span
                              className={`font-bold ${
                                autoReviewScores[item.agent_id].score >= 80
                                  ? "text-green-500"
                                  : autoReviewScores[item.agent_id].score >= 60
                                  ? "text-yellow-500"
                                  : "text-red-500"
                              }`}
                            >
                              {autoReviewScores[item.agent_id].score} / 100
                            </span>
                            {autoReviewScores[item.agent_id].passed ? (
                              <Badge variant="default" className="bg-green-500 text-xs">审查通过</Badge>
                            ) : (
                              <Badge variant="destructive" className="text-xs">需要改进</Badge>
                            )}
                          </div>
                        </div>
                      )}
                      <div className="flex gap-2">
                      <Button
                        size="sm"
                        className="gap-1"
                        disabled={processing === item.agent_id}
                        onClick={() => handleReview(item.agent_id, "approve")}
                      >
                        <CheckCircle2 className="h-4 w-4" />
                        通过
                      </Button>
                      <Button
                        size="sm"
                        variant="destructive"
                        className="gap-1"
                        disabled={processing === item.agent_id}
                        onClick={() => handleReview(item.agent_id, "reject")}
                      >
                        <XCircle className="h-4 w-4" />
                        拒绝
                      </Button>
                      </div>
                    </CardContent>
                  )}
                  {item.review_status === "approved" && (
                    <CardContent>
                      <Badge variant="outline" className="text-green-500">
                        <CheckCircle2 className="mr-1 h-3 w-3" />
                        已上架
                      </Badge>
                    </CardContent>
                  )}
                </Card>
              );
            })
          )}
        </div>
      </main>
    </div>
  );
}
