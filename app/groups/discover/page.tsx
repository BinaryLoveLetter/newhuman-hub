"use client";

import { useEffect, useState, useCallback } from "react";
import { NavBar } from "@/components/nav-bar";
import { GroupCard } from "@/components/groups/group-card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Search, Loader2 } from "lucide-react";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { useRouter } from "next/navigation";
import { insertData } from "@/lib/supabase/typed-client";
import type { UserRow } from "@/lib/connector/types";

const categories = [
  { key: "", label: "全部" },
  { key: "tech", label: "技术" },
  { key: "creative", label: "创意" },
  { key: "business", label: "商业" },
  { key: "education", label: "教育" },
  { key: "gaming", label: "游戏" },
  { key: "lifestyle", label: "生活" },
];

interface DiscoverGroup {
  id: string;
  name: string;
  description: string;
  avatar_url: string | null;
  category: string;
  member_count: { count: number }[];
  agents: { count: number }[];
  tags: { tag: string }[];
  joined: boolean;
}

export default function DiscoverPage() {
  const [groups, setGroups] = useState<DiscoverGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState("");
  const [query, setQuery] = useState("");
  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const getSupabase = useSupabase();
  const router = useRouter();

  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) supabase.from("users").select("*").eq("id", user.id).single().then(({ data }) => {
        setCurrentUser(data as unknown as UserRow);
      });
    });
  }, [getSupabase]);

  const loadGroups = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (category) params.set("category", category);
      if (query) params.set("q", query);
      const res = await fetch(`/api/groups/discover?${params}`);
      const data = await res.json();
      setGroups(data.groups ?? []);
    } catch {} finally {
      setLoading(false);
    }
  }, [category, query]);

  useEffect(() => { loadGroups(); }, [loadGroups]);

  async function handleJoin(groupId: string) {
    const supabase = getSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return;
    await supabase.from("group_members").insert(insertData("group_members", {
      group_id: groupId,
      user_id: user.id,
      role: "member",
    }));
    setGroups(prev => prev.map(g => g.id === groupId ? { ...g, joined: true } : g));
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <NavBar user={currentUser} />

      <div className="mx-auto w-full max-w-4xl p-4">
        <h1 className="mb-4 text-2xl font-bold">发现群组</h1>

        <div className="mb-4 flex gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => e.key === "Enter" && loadGroups()}
              placeholder="搜索群组..."
              className="pl-9"
            />
          </div>
          <Button onClick={loadGroups}>搜索</Button>
        </div>

        <div className="mb-4 flex flex-wrap gap-2">
          {categories.map(c => (
            <button
              key={c.key}
              className={`rounded-full px-3 py-1 text-sm transition-colors ${
                category === c.key ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-accent"
              }`}
              onClick={() => setCategory(c.key)}
            >
              {c.label}
            </button>
          ))}
        </div>

        {loading ? (
          <div className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" /></div>
        ) : groups.length === 0 ? (
          <p className="py-12 text-center text-muted-foreground">暂无群组</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {groups.map(g => (
              <GroupCard key={g.id} group={g} onClick={id => router.push(`/chat/${id}`)} onJoin={handleJoin} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
