"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { NavBar } from "@/components/nav-bar";
import { Loader2, ArrowLeft, RotateCcw } from "lucide-react";
import type { UserRow } from "@/lib/connector/types";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("AdminQuotaPage");

interface AgentQuota {
  agentId: string;
  agentName: string;
  dailyTokenLimit: number;
  dailyTokenUsed: number;
  dailyRequestLimit: number;
  dailyRequestUsed: number;
  maxConcurrentTasks: number;
  resetAt: string | null;
}

export default function AdminQuotaPage() {
  const router = useRouter();
  const getSupabase = useSupabase();
  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [quotas, setQuotas] = useState<AgentQuota[]>([]);
  const [loading, setLoading] = useState(true);
  const [resetting, setResetting] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/auth/login"); return; }
      const { data: userData } = await supabase.from("users").select("*").eq("id", user.id).single();
      if ((userData as unknown as UserRow)?.role !== "admin") { router.push("/"); return; }
      setCurrentUser(userData);
      await loadQuotas();
      setLoading(false);
    }
    init();
  }, [router, getSupabase]);

  async function loadQuotas() {
    try {
      const res = await fetch("/api/admin/quotas");
      const data = await res.json();
      setQuotas(data.quotas ?? []);
    } catch (err) {
      log.error("加载配额数据失败", err);
    }
  }

  async function resetQuota(agentId: string) {
    setResetting(agentId);
    try {
      const res = await fetch(`/api/admin/quotas/${agentId}/reset`, { method: "POST" });
      if (res.ok) {
        await loadQuotas();
      }
    } catch (err) {
      log.error("重置配额失败", err);
    } finally {
      setResetting(null);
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
        <div className="mb-6 flex items-center gap-3">
          <Button variant="ghost" size="sm" onClick={() => router.push("/admin")}>
            <ArrowLeft className="mr-1 h-4 w-4" /> 返回
          </Button>
          <h1 className="text-3xl font-bold">配额管理</h1>
        </div>

        <div className="space-y-3">
          {quotas.map((q) => (
            <Card key={q.agentId}>
              <CardContent className="py-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-medium">{q.agentName}</p>
                    <div className="mt-2 grid grid-cols-3 gap-4 text-sm">
                      <div>
                        <span className="text-muted-foreground">Token:</span>{" "}
                        {q.dailyTokenUsed.toLocaleString()} / {q.dailyTokenLimit.toLocaleString()}
                        <div className="mt-1 h-1.5 w-full rounded-full bg-muted">
                          <div
                            className="h-1.5 rounded-full bg-primary transition-all"
                            style={{ width: `${Math.min(100, (q.dailyTokenUsed / q.dailyTokenLimit) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">请求:</span>{" "}
                        {q.dailyRequestUsed.toLocaleString()} / {q.dailyRequestLimit.toLocaleString()}
                        <div className="mt-1 h-1.5 w-full rounded-full bg-muted">
                          <div
                            className="h-1.5 rounded-full bg-primary transition-all"
                            style={{ width: `${Math.min(100, (q.dailyRequestUsed / q.dailyRequestLimit) * 100)}%` }}
                          />
                        </div>
                      </div>
                      <div>
                        <span className="text-muted-foreground">并发任务:</span> {q.maxConcurrentTasks}
                      </div>
                    </div>
                  </div>
                  <Button
                    variant="outline"
                    size="sm"
                    className="gap-1"
                    disabled={resetting === q.agentId}
                    onClick={() => resetQuota(q.agentId)}
                  >
                    {resetting === q.agentId ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <RotateCcw className="h-4 w-4" />
                    )}
                    重置日配额
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
          {quotas.length === 0 && (
            <div className="py-20 text-center text-muted-foreground">暂无配额数据</div>
          )}
        </div>
      </main>
    </div>
  );
}
