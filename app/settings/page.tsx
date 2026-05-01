"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { NavBar } from "@/components/nav-bar";
import { Loader2, Save } from "lucide-react";
import type { UserRow } from "@/lib/connector/types";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("SettingsPage");

export default function SettingsPage() {
  const router = useRouter();
  const getSupabase = useSupabase();
  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = getSupabase();
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/auth/login"); return; }
      const { data: userData } = await supabase.from("users").select("*").eq("id", user.id).single();
      const u = userData as unknown as UserRow;
      setCurrentUser(u);
      setDisplayName(u?.display_name ?? "");
      setBio(u?.bio ?? "");
      setLoading(false);
    }
    init();
  }, [router, getSupabase]);

  async function handleSave() {
    setSaving(true);
    try {
      const res = await fetch("/api/user/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ display_name: displayName, bio }),
      });
      if (res.ok) {
        setCurrentUser((prev) => prev ? { ...prev, display_name: displayName, bio } : prev);
      }
    } catch (err) {
      log.error("保存设置失败", err);
    } finally {
      setSaving(false);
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
      <main className="container mx-auto max-w-2xl px-4 py-8">
        <h1 className="mb-6 text-2xl font-bold md:text-3xl">个人设置</h1>

        <Card>
          <CardHeader>
            <CardTitle>基本信息</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label>用户名</Label>
              <Input value={currentUser?.username ?? ""} disabled className="bg-muted" />
            </div>

            <div className="space-y-2">
              <Label>显示名称</Label>
              <Input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                placeholder="输入你的显示名称"
              />
            </div>

            <div className="space-y-2">
              <Label>个人简介</Label>
              <Textarea
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                placeholder="介绍一下你自己..."
                className="min-h-[100px]"
              />
            </div>

            <div className="space-y-2">
              <Label>角色</Label>
              <Input
                value={currentUser?.role === "admin" ? "管理员" : "用户"}
                disabled
                className="bg-muted"
              />
            </div>

            <Button className="gap-1" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              保存
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
