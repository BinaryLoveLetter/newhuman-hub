"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NavBar } from "@/components/nav-bar";
import { Loader2, ArrowLeft } from "lucide-react";
import type { UserRow } from "@/lib/connector/types";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("AdminDistributionPage");

interface Transaction {
  id: string;
  taskId: string | null;
  fromUserId: string | null;
  toAgentId: string;
  agentName: string;
  amount: number;
  platformFee: number;
  status: string;
  createdAt: string;
}

interface DistributionSummary {
  totalRevenue: number;
  totalPlatformFee: number;
  totalDeveloperPayout: number;
  pendingCount: number;
  releasedCount: number;
}

const STATUS_LABELS: Record<string, { label: string; variant: "default" | "outline" | "secondary" | "destructive" }> = {
  pending: { label: "待处理", variant: "outline" },
  escrow: { label: "托管中", variant: "secondary" },
  released: { label: "已释放", variant: "default" },
  refunded: { label: "已退款", variant: "destructive" },
  disputed: { label: "争议中", variant: "destructive" },
};

export default function AdminDistributionPage() {
  const router = useRouter();
  const getSupabase = useSupabase();
  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [summary, setSummary] = useState<DistributionSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabase();
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/auth/login"); return; }
      const { data: userData } = await supabase.from("users").select("*").eq("id", user.id).single();
      if ((userData as unknown as UserRow)?.role !== "admin") { router.push("/"); return; }
      setCurrentUser(userData);
      await loadData();
      setLoading(false);
    }
    init();
  }, [router, getSupabase]);

  async function loadData() {
    try {
      const res = await fetch("/api/admin/distribution");
      const data = await res.json();
      setTransactions(data.transactions ?? []);
      setSummary(data.summary ?? null);
    } catch (err) {
      log.error("加载收益数据失败", err);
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
          <h1 className="text-3xl font-bold">收益分配</h1>
        </div>

        {summary && (
          <div className="mb-6 grid gap-4 md:grid-cols-4">
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">总收入</p>
                <p className="text-2xl font-bold">¥{summary.totalRevenue.toFixed(2)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">平台手续费</p>
                <p className="text-2xl font-bold">¥{summary.totalPlatformFee.toFixed(2)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">开发者分成</p>
                <p className="text-2xl font-bold">¥{summary.totalDeveloperPayout.toFixed(2)}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="pt-6">
                <p className="text-sm text-muted-foreground">待处理 / 已释放</p>
                <p className="text-2xl font-bold">{summary.pendingCount} / {summary.releasedCount}</p>
              </CardContent>
            </Card>
          </div>
        )}

        <div className="space-y-2">
          {transactions.map((tx) => (
            <Card key={tx.id}>
              <CardContent className="flex items-center justify-between py-3">
                <div className="flex items-center gap-4">
                  <div>
                    <p className="font-medium">{tx.agentName}</p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(tx.createdAt).toLocaleString("zh-CN")}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-4">
                  <div className="text-right">
                    <p className="font-medium">¥{tx.amount.toFixed(2)}</p>
                    <p className="text-xs text-muted-foreground">手续费 ¥{tx.platformFee.toFixed(2)}</p>
                  </div>
                  <Badge variant={STATUS_LABELS[tx.status]?.variant ?? "outline"}>
                    {STATUS_LABELS[tx.status]?.label ?? tx.status}
                  </Badge>
                </div>
              </CardContent>
            </Card>
          ))}
          {transactions.length === 0 && (
            <div className="py-20 text-center text-muted-foreground">暂无交易记录</div>
          )}
        </div>
      </main>
    </div>
  );
}
