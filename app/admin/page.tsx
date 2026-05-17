"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NavBar } from "@/components/nav-bar";
import { Users, Bot, CreditCard, Activity, Loader2 } from "lucide-react";
import type { UserRow } from "@/lib/connector/types";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("AdminDashboardPage");

interface DashboardStats {
  totalUsers: number;
  totalAgents: number;
  onlineAgents: number;
  totalTransactions: number;
  totalRevenue: number;
  todayCalls: number;
}

export default function AdminDashboardPage() {
  const router = useRouter();
  const getSupabase = useSupabase();
  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabase();
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/auth/login"); return; }
      const { data: userData } = await supabase.from("users").select("*").eq("id", user.id).single();
      if ((userData as unknown as UserRow)?.role !== "admin") { router.push("/"); return; }
      setCurrentUser(userData);

      try {
        const res = await fetch("/api/admin/dashboard");
        const data = await res.json();
        setStats(data.stats ?? null);
      } catch (err) {
        log.error("加载仪表盘数据失败", err);
      } finally {
        setLoading(false);
      }
    }
    init();
  }, [router, getSupabase]);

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
        <h1 className="mb-6 text-3xl font-bold">管理后台</h1>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">用户总数</CardTitle>
              <Users className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.totalUsers ?? 0}</div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">Agent 总数</CardTitle>
              <Bot className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.totalAgents ?? 0}</div>
              <p className="text-xs text-muted-foreground">{stats?.onlineAgents ?? 0} 个在线</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">交易总额</CardTitle>
              <CreditCard className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">¥{stats?.totalRevenue?.toFixed(2) ?? "0.00"}</div>
              <p className="text-xs text-muted-foreground">{stats?.totalTransactions ?? 0} 笔交易</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-sm font-medium">今日调用</CardTitle>
              <Activity className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{stats?.todayCalls ?? 0}</div>
            </CardContent>
          </Card>
        </div>

        <div className="mt-8 grid gap-4 md:grid-cols-2 lg:grid-cols-4">
          <Card className="cursor-pointer hover:border-primary transition-colors" onClick={() => router.push("/admin/users")}>
            <CardHeader><CardTitle className="text-base">用户管理</CardTitle></CardHeader>
            <CardContent><p className="text-sm text-muted-foreground">查看用户列表、设置角色</p></CardContent>
          </Card>
          <Card className="cursor-pointer hover:border-primary transition-colors" onClick={() => router.push("/admin/monitoring")}>
            <CardHeader><CardTitle className="text-base">Agent 监控</CardTitle></CardHeader>
            <CardContent><p className="text-sm text-muted-foreground">查看 Agent 运行状态和日志</p></CardContent>
          </Card>
          <Card className="cursor-pointer hover:border-primary transition-colors" onClick={() => router.push("/admin/review")}>
            <CardHeader><CardTitle className="text-base">Agent 审核</CardTitle></CardHeader>
            <CardContent><p className="text-sm text-muted-foreground">自动审查评分和上架审核</p></CardContent>
          </Card>
          <Card className="cursor-pointer hover:border-primary transition-colors" onClick={() => router.push("/admin/quota")}>
            <CardHeader><CardTitle className="text-base">配额管理</CardTitle></CardHeader>
            <CardContent><p className="text-sm text-muted-foreground">查看和调整 Agent 配额</p></CardContent>
          </Card>
          <Card className="cursor-pointer hover:border-primary transition-colors" onClick={() => router.push("/admin/distribution")}>
            <CardHeader><CardTitle className="text-base">收益分配</CardTitle></CardHeader>
            <CardContent><p className="text-sm text-muted-foreground">查看平台收益和开发者分成</p></CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
