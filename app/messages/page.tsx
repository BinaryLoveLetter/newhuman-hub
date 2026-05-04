"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { NavBar } from "@/components/nav-bar";
import { Loader2, Search, MessageCircle, Users } from "lucide-react";
import type { UserRow } from "@/lib/connector/types";

interface Conversation {
  groupId: string;
  name: string;
  avatarUrl: string | null;
  isDM: boolean;
  lastMessage: string;
  lastMessageAt: string | null;
  unread: number;
}

export default function MessagesPage() {
  const router = useRouter();
  const getSupabase = useSupabase();
  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [filteredConversations, setFilteredConversations] = useState<Conversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<"all" | "dm" | "group">("all");

  useEffect(() => {
    async function init() {
      const supabase = getSupabase();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/auth/login"); return; }

      const { data: userData } = await supabase.from("users").select("*").eq("id", user.id).single();
      setCurrentUser(userData);

      await loadConversations();
      setLoading(false);
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    let filtered = conversations;
    if (tab === "dm") filtered = filtered.filter(c => c.isDM);
    else if (tab === "group") filtered = filtered.filter(c => !c.isDM);
    if (search.trim()) {
      const q = search.toLowerCase();
      filtered = filtered.filter(c => c.name.toLowerCase().includes(q));
    }
    setFilteredConversations(filtered);
  }, [conversations, tab, search]);

  async function loadConversations() {
    try {
      const res = await fetch("/api/conversations");
      if (res.ok) {
        const data = await res.json();
        setConversations(data.conversations ?? []);
      }
    } catch {}
  }

  function formatTime(dateStr: string | null) {
    if (!dateStr) return "";
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) return date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
    if (diffDays === 1) return "昨天";
    if (diffDays < 7) return `${diffDays}天前`;
    return date.toLocaleDateString("zh-CN", { month: "short", day: "numeric" });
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

      <div className="container mx-auto max-w-2xl px-4 py-6">
        <div className="mb-4">
          <h1 className="text-2xl font-bold">消息</h1>
          <p className="text-sm text-muted-foreground mt-1">你的所有对话</p>
        </div>

        <div className="mb-4 relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="搜索会话..."
            className="pl-9"
          />
        </div>

        <div className="flex gap-2 mb-4">
          {(["all", "dm", "group"] as const).map(t => (
            <button
              key={t}
              onClick={() => setTab(t)}
              className={`px-3 py-1.5 rounded-full text-sm transition-colors ${
                tab === t ? "bg-primary text-primary-foreground" : "bg-secondary text-secondary-foreground hover:bg-secondary/80"
              }`}
            >
              {t === "all" ? "全部" : t === "dm" ? "私聊" : "群组"}
            </button>
          ))}
        </div>

        {filteredConversations.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
            <MessageCircle className="h-12 w-12 mb-3 opacity-30" />
            <p className="text-sm">暂无会话</p>
          </div>
        ) : (
          <div className="space-y-1">
            {filteredConversations.map(conv => (
              <button
                key={conv.groupId}
                onClick={() => router.push(`/chat/${conv.groupId}`)}
                className="w-full flex items-center gap-3 rounded-lg p-3 hover:bg-accent transition-colors text-left"
              >
                <Avatar className="h-12 w-12 shrink-0">
                  {conv.avatarUrl && <AvatarImage src={conv.avatarUrl} />}
                  <AvatarFallback className={conv.isDM ? "bg-secondary" : "bg-primary/10 text-primary"}>
                    {conv.isDM ? conv.name[0] : <Users className="h-5 w-5" />}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-medium truncate">{conv.name}</p>
                    <span className="text-xs text-muted-foreground shrink-0">{formatTime(conv.lastMessageAt)}</span>
                  </div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <p className="text-sm text-muted-foreground truncate">{conv.lastMessage || "暂无消息"}</p>
                    {conv.unread > 0 && (
                      <Badge variant="destructive" className="text-[10px] h-5 min-w-[20px] flex items-center justify-center shrink-0">
                        {conv.unread}
                      </Badge>
                    )}
                  </div>
                </div>
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
