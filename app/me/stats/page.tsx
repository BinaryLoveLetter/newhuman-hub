"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { NavBar } from "@/components/nav-bar";
import { UserStatsDashboard } from "@/components/stats/user-stats-dashboard";
import { ArrowLeft } from "lucide-react";
import { useSupabase } from "@/lib/hooks/use-supabase";
import type { UserRow } from "@/lib/connector/types";

export default function UserStatsPage() {
  const router = useRouter();
  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [loading, setLoading] = useState(true);
  const getSupabase = useSupabase();

  useEffect(() => {
    (async () => {
      const supabase = getSupabase();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push("/auth/login");
        return;
      }
      const { data: userRow } = await supabase
        .from("users")
        .select("*")
        .eq("id", user.id)
        .single();
      setCurrentUser(userRow as unknown as UserRow);
      setLoading(false);
    })();
  }, [getSupabase, router]);

  if (loading) {
    return (
      <div className="min-h-screen bg-background">
        <NavBar user={null} />
        <div className="container mx-auto px-4 py-8">
          <div className="mx-auto max-w-3xl">
            <div className="h-96 animate-pulse rounded-xl bg-muted" />
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <NavBar user={currentUser} />
      <main className="container mx-auto px-4 py-8">
        <div className="mx-auto max-w-3xl">
          <div className="mb-6 flex items-center gap-4">
            <Button variant="ghost" size="icon" onClick={() => router.back()}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <div>
              <h1 className="text-2xl font-bold">我的数据</h1>
              <p className="text-sm text-muted-foreground">查看你的平台活跃数据和兴趣画像</p>
            </div>
          </div>
          <UserStatsDashboard />
        </div>
      </main>
    </div>
  );
}
