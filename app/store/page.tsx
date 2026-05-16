"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { NavBar } from "@/components/nav-bar";
import { AuthPromptBanner } from "@/components/auth-prompt-banner";
import { DeployDialog } from "@/components/deploy-dialog";
import { useToast } from "@/components/ui/toast";
import { Store, Search, Bot, Star, Download, Loader2, Rocket, FileCheck, ShieldCheck } from "lucide-react";
import type { UserRow, AgentReviewRow } from "@/lib/connector/types";

const CATEGORY_OPTIONS = [
  { value: "", label: "全部" },
  { value: "writing", label: "写作" },
  { value: "coding", label: "编程" },
  { value: "analysis", label: "分析" },
  { value: "translation", label: "翻译" },
  { value: "design", label: "设计" },
  { value: "general", label: "通用" },
];

interface StoreAgent {
  agent_id: string;
  is_listed: boolean;
  review_status: string;
  agents: {
    id: string;
    name: string;
    description: string;
    avatar_url: string | null;
    agent_type: string;
    category: string;
    owner_id: string;
  } | null;
}

export default function StorePage() {
  const router = useRouter();
  const getSupabase = useSupabase();
  const { toast } = useToast();

  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [agents, setAgents] = useState<StoreAgent[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [deploying, setDeploying] = useState<string | null>(null);
  const [deployDialogOpen, setDeployDialogOpen] = useState(false);
  const [deployTarget, setDeployTarget] = useState<StoreAgent | null>(null);
  const [reviewScores, setReviewScores] = useState<Record<string, { score: number; passed: boolean }>>({});
  const [sortByScore, setSortByScore] = useState(false);

  const loadStoreAgents = useCallback(async (cat?: string, q?: string) => {
    try {
      const params = new URLSearchParams();
      if (cat) params.set("category", cat);
      if (q) params.set("search", q);
      const res = await fetch(`/api/store/list?${params.toString()}`);
      const data = await res.json();
      const items = (data.agents ?? []) as StoreAgent[];
      setAgents(items);

      // 获取审查评分
      if (items.length > 0) {
        const supabase = getSupabase();
        const agentIds = items.map((i) => i.agent_id);
        const { data: reviews } = await supabase
          .from("agent_reviews")
          .select("agent_id, overall_score, passed")
          .in("agent_id", agentIds)
          .order("created_at", { ascending: false });

        if (reviews) {
          const map: Record<string, { score: number; passed: boolean }> = {};
          for (const r of reviews as unknown as AgentReviewRow[]) {
            if (!map[r.agent_id]) {
              map[r.agent_id] = { score: r.overall_score, passed: r.passed };
            }
          }
          setReviewScores(map);
        }
      }
    } catch {
      setAgents([]);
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
      setCurrentUser(userData);

      await loadStoreAgents();
      setLoading(false);
    }

    init();
  }, [router, getSupabase, loadStoreAgents]);

  async function handleDeploy(groupId: string): Promise<{ success: boolean; error?: string }> {
    if (!deployTarget) return { success: false, error: "未选择 Agent" };

    setDeploying(deployTarget.agent_id);
    try {
      const res = await fetch("/api/store/deploy", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: deployTarget.agent_id, groupId }),
      });
      const data = await res.json();
      if (data.success) {
        toast("success", `「${deployTarget.agents?.name}」已成功部署到群组`);
        return { success: true };
      } else {
        return { success: false, error: data.error };
      }
    } catch {
      return { success: false, error: "部署请求失败" };
    } finally {
      setDeploying(null);
    }
  }

  function openDeployDialog(item: StoreAgent) {
    setDeployTarget(item);
    setDeployDialogOpen(true);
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
            <Store className="h-8 w-8" />
            Agent Store
          </h1>
          <p className="text-muted-foreground">浏览已上架的 Agent，一键部署到你的群组</p>
        </div>

        <div className="mb-6 flex flex-col gap-4 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="搜索 Agent..."
              className="pl-10"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") loadStoreAgents(category, search);
              }}
            />
          </div>
          <div className="flex gap-2 flex-wrap">
            {CATEGORY_OPTIONS.map((opt) => (
              <Button
                key={opt.value}
                variant={category === opt.value ? "default" : "outline"}
                size="sm"
                onClick={() => {
                  setCategory(opt.value);
                  loadStoreAgents(opt.value, search);
                }}
              >
                {opt.label}
              </Button>
            ))}
            <Button
              variant={sortByScore ? "default" : "outline"}
              size="sm"
              className="gap-1"
              onClick={() => {
                setSortByScore(!sortByScore);
                if (!sortByScore) {
                  const sorted = [...agents].sort(
                    (a, b) =>
                      (reviewScores[b.agent_id]?.score ?? -1) -
                      (reviewScores[a.agent_id]?.score ?? -1)
                  );
                  setAgents(sorted);
                } else {
                  loadStoreAgents(category, search);
                }
              }}
            >
              <ShieldCheck className="h-3.5 w-3.5" />
              按评分
            </Button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {agents.length === 0 ? (
            <div className="col-span-full py-20 text-center text-muted-foreground">
              <Store className="mx-auto mb-4 h-12 w-12 opacity-50" />
              <p>暂无已上架的 Agent</p>
            </div>
          ) : (
            agents.map((item) => {
              const agent = item.agents;
              if (!agent) return null;

              return (
                <Card key={item.agent_id} className="flex flex-col">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                          <Bot className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <CardTitle className="text-lg">{agent.name}</CardTitle>
                          <CardDescription className="line-clamp-1">
                            {agent.description || "暂无描述"}
                          </CardDescription>
                        </div>
                      </div>
                      <Badge variant="outline" className="text-xs">
                        {agent.agent_type}
                      </Badge>
                    </div>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col justify-between gap-4">
                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Star className="h-4 w-4" />
                        已上架
                      </span>
                      <span className="flex items-center gap-1">
                        <Download className="h-4 w-4" />
                        可部署
                      </span>
                      {reviewScores[item.agent_id] && (
                        <span
                          className={`flex items-center gap-1 font-semibold ${
                            reviewScores[item.agent_id].score >= 80
                              ? "text-green-500"
                              : reviewScores[item.agent_id].score >= 60
                              ? "text-yellow-500"
                              : "text-red-500"
                          }`}
                        >
                          <FileCheck className="h-4 w-4" />
                          {reviewScores[item.agent_id].score}分
                        </span>
                      )}
                    </div>
                    <Button
                      className="gap-1"
                      disabled={deploying === item.agent_id}
                      onClick={() => openDeployDialog(item)}
                    >
                      {deploying === item.agent_id ? (
                        <>
                          <Loader2 className="h-4 w-4 animate-spin" />
                          部署中...
                        </>
                      ) : (
                        <>
                          <Rocket className="h-4 w-4" />
                          一键部署
                        </>
                      )}
                    </Button>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </main>

      <DeployDialog
        open={deployDialogOpen}
        onOpenChange={setDeployDialogOpen}
        agentName={deployTarget?.agents?.name || ""}
        onDeploy={handleDeploy}
      />
      <AuthPromptBanner />
    </div>
  );
}
