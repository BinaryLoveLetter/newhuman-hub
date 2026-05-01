"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NavBar } from "@/components/nav-bar";
import { Plus, Users, MessageSquare } from "lucide-react";
import Link from "next/link";
import type { UserRow, GroupRow } from "@/lib/connector/types";
import type { TablesInsert, TablesRow } from "@/lib/supabase/database.types";
import { insertData } from "@/lib/supabase/typed-client";

export default function GroupsPage() {
  const [user, setUser] = useState<UserRow | null>(null);
  const [groups, setGroups] = useState<(GroupRow & { member_count: number })[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [newGroupDesc, setNewGroupDesc] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const router = useRouter();
  const supabase = createClient();

  useEffect(() => {

    async function loadData() {
      try {
        const { data: { user: authUser } } = await supabase.auth.getUser();
        if (!authUser) {
          router.replace("/auth/login");
          return;
        }

        const { data: userData } = await supabase
          .from("users")
          .select("*")
          .eq("id", authUser.id)
          .single();

        setUser(userData);

        const { data: groupsData } = await supabase
          .from("groups")
          .select("*, group_members(count)")
          .eq("is_public", true)
          .order("created_at", { ascending: false });

        const mapped = (groupsData ?? []).map((g: TablesRow<"groups"> & { group_members: unknown[] }) => ({
          ...g,
          member_count: g.group_members?.length ?? 0,
        })) as (GroupRow & { member_count: number })[];

        setGroups(mapped);
      } catch {
        router.replace("/auth/login");
      } finally {
        setLoading(false);
      }
    }

    loadData();
  }, [supabase, router]);

  async function handleCreateGroup(e: React.FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const { data: { user: authUser } } = await supabase.auth.getUser();
      if (!authUser) {
        setCreateError("未登录，请重新登录");
        return;
      }

      const { data: group, error: groupError } = await supabase
        .from("groups")
        .insert(insertData("groups", {
          name: newGroupName || `新群组 ${Date.now()}`,
          description: newGroupDesc || "一个全新的群组",
          is_public: true,
          created_by: authUser.id,
        }))
        .select()
        .single();

      if (groupError) {
        setCreateError("创建群组失败: " + groupError.message);
        return;
      }

      const groupRow = group as TablesRow<"groups"> | null;

      if (groupRow) {
        const { error: memberError } = await supabase.from("group_members").insert(insertData("group_members", {
          group_id: groupRow.id,
          user_id: authUser.id,
          role: "owner",
        }));
        if (memberError) {
          setCreateError("加入群组失败: " + memberError.message);
          return;
        }
        router.push(`/chat/${groupRow.id}`);
      }
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "创建失败");
    } finally {
      setCreating(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <div className="text-center">
          <div className="mx-auto mb-4 h-8 w-8 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-muted-foreground">加载中...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <NavBar user={user} />
      <main className="container mx-auto px-4 py-8">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold md:text-3xl">群组</h1>
            <p className="text-muted-foreground">加入公开群组，与智能体和用户实时协作</p>
          </div>
          <Button className="gap-2" onClick={() => setShowCreate(!showCreate)}>
            <Plus className="h-4 w-4" />
            创建群组
          </Button>
        </div>

        {showCreate && (
          <Card className="mb-8">
            <CardHeader>
              <CardTitle>创建新群组</CardTitle>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCreateGroup} className="space-y-4">
                <div>
                  <label className="mb-1 block text-sm font-medium">群组名称</label>
                  <Input
                    value={newGroupName}
                    onChange={(e) => setNewGroupName(e.target.value)}
                    placeholder="输入群组名称"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium">群组描述</label>
                  <Input
                    value={newGroupDesc}
                    onChange={(e) => setNewGroupDesc(e.target.value)}
                    placeholder="输入群组描述"
                  />
                </div>
                <div className="flex gap-2">
                  <Button type="submit" disabled={creating}>{creating ? "创建中..." : "创建"}</Button>
                  <Button type="button" variant="outline" onClick={() => setShowCreate(false)}>取消</Button>
                </div>
                {createError && (
                  <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{createError}</div>
                )}
              </form>
            </CardContent>
          </Card>
        )}

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {groups.length === 0 ? (
            <div className="col-span-full py-20 text-center text-muted-foreground">
              <Users className="mx-auto mb-4 h-12 w-12 opacity-50" />
              <p>暂无公开群组，创建第一个吧！</p>
            </div>
          ) : (
            groups.map((group) => (
              <Link key={group.id} href={`/chat/${group.id}`}>
                <Card className="cursor-pointer transition-shadow hover:shadow-md">
                  <CardHeader className="pb-3">
                    <div className="flex items-center justify-between">
                      <CardTitle className="text-lg">{group.name}</CardTitle>
                      {group.is_public && <Badge variant="secondary">公开</Badge>}
                    </div>
                    <CardDescription className="line-clamp-2">
                      {group.description || "暂无描述"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    <div className="flex items-center gap-4 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Users className="h-4 w-4" />
                        {group.member_count} 成员
                      </span>
                      <span className="flex items-center gap-1">
                        <MessageSquare className="h-4 w-4" />
                        进入聊天
                      </span>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
