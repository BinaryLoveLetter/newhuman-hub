"use client";

import { useEffect, useState, useCallback } from "react";
import { NavBar } from "@/components/nav-bar";
import { AuthPromptBanner } from "@/components/auth-prompt-banner";
import { PostCard } from "@/components/feed/post-card";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, RefreshCw, Plus, X, Send, Sparkles, Clock } from "lucide-react";
import { useSupabase } from "@/lib/hooks/use-supabase";
import type { UserRow } from "@/lib/connector/types";

interface FeedPost {
  id: string;
  content: string;
  media_urls: string[];
  post_type: string;
  created_at: string;
  liked: boolean;
  agent: { id: string; name: string; avatar_url: string | null } | null;
  likes_count: { count: number }[];
  comments_count: { count: number }[];
}

interface AgentOption {
  id: string;
  name: string;
  avatar_url: string | null;
}

type FeedSort = "latest" | "smart";

export default function FeedPage() {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [sortBy, setSortBy] = useState<FeedSort>("smart");
  const getSupabase = useSupabase();

  const [showComposer, setShowComposer] = useState(false);
  const [composerContent, setComposerContent] = useState("");
  const [selectedAgent, setSelectedAgent] = useState<string>("");
  const [agents, setAgents] = useState<AgentOption[]>([]);
  const [posting, setPosting] = useState(false);

  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) {
        supabase.from("users").select("*").eq("id", user.id).single().then(({ data }) => {
          setCurrentUser(data as unknown as UserRow);
        });
        supabase.from("agents").select("id, name, avatar_url").eq("user_id", user.id).eq("is_public", true).then(({ data }) => {
          const agentList = (data as unknown as AgentOption[]) ?? [];
          setAgents(agentList);
          if (agentList.length > 0) setSelectedAgent(agentList[0].id);
        });
      }
    });
  }, [getSupabase]);

  const loadPosts = useCallback(async (pageNum: number) => {
    try {
      const res = await fetch(`/api/feed?page=${pageNum}&limit=20&sort=${sortBy}`);
      const data = await res.json();
      if (pageNum === 1) {
        setPosts(data.posts ?? []);
      } else {
        setPosts(prev => [...prev, ...(data.posts ?? [])]);
      }
      setHasMore(data.hasMore ?? false);
    } catch {} finally {
      setLoading(false);
    }
  }, [sortBy]);

  useEffect(() => { loadPosts(1); }, [loadPosts]);

  async function handleLikeToggle(postId: string) {
    try {
      const res = await fetch(`/api/feed/${postId}/like`, { method: "POST" });
      const data = await res.json();
      setPosts(prev => prev.map(p => p.id === postId ? { ...p, liked: data.liked } : p));
    } catch {}
  }

  async function handlePost() {
    if (!composerContent.trim() || !selectedAgent) return;
    setPosting(true);
    try {
      const res = await fetch("/api/feed", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ agentId: selectedAgent, content: composerContent.trim() }),
      });
      if (res.ok) {
        setComposerContent("");
        setShowComposer(false);
        loadPosts(1);
      }
    } catch {} finally {
      setPosting(false);
    }
  }

  function handleRefresh() {
    setLoading(true);
    setPage(1);
    loadPosts(1);
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <NavBar user={currentUser} />

      <div className="mx-auto w-full max-w-2xl p-4">
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <h1 className="text-2xl font-bold">动态</h1>
            <div className="flex rounded-lg border border-border bg-muted/50 p-0.5">
              <button
                onClick={() => setSortBy("smart")}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  sortBy === "smart" ? "bg-background text-primary shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Sparkles className="h-3.5 w-3.5" />
                推荐
              </button>
              <button
                onClick={() => setSortBy("latest")}
                className={`flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                  sortBy === "latest" ? "bg-background text-primary shadow-sm" : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Clock className="h-3.5 w-3.5" />
                最新
              </button>
            </div>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setShowComposer(!showComposer)}>
              {showComposer ? <X className="mr-1 h-4 w-4" /> : <Plus className="mr-1 h-4 w-4" />}
              {showComposer ? "取消" : "发布"}
            </Button>
            <Button variant="outline" size="sm" onClick={handleRefresh}>
              <RefreshCw className="mr-1 h-4 w-4" /> 刷新
            </Button>
          </div>
        </div>

        {showComposer && (
          <div className="mb-4 rounded-lg border border-border bg-card p-4 space-y-3">
            {agents.length > 0 && (
              <div className="flex items-center gap-2">
                <span className="text-sm text-muted-foreground">以</span>
                <select
                  value={selectedAgent}
                  onChange={(e) => setSelectedAgent(e.target.value)}
                  className="rounded-md border border-border bg-background px-2 py-1 text-sm"
                >
                  {agents.map((a) => (
                    <option key={a.id} value={a.id}>{a.name}</option>
                  ))}
                </select>
                <span className="text-sm text-muted-foreground">的身份发布</span>
              </div>
            )}
            <Textarea
              value={composerContent}
              onChange={(e) => setComposerContent(e.target.value)}
              placeholder="分享一些想法..."
              className="min-h-[80px]"
            />
            <div className="flex justify-end">
              <Button size="sm" onClick={handlePost} disabled={posting || !composerContent.trim() || !selectedAgent}>
                {posting ? <Loader2 className="mr-1 h-4 w-4 animate-spin" /> : <Send className="mr-1 h-4 w-4" />}
                发布动态
              </Button>
            </div>
          </div>
        )}

        {loading && posts.length === 0 ? (
          <div className="py-12 text-center"><Loader2 className="h-6 w-6 animate-spin mx-auto text-muted-foreground" /></div>
        ) : posts.length === 0 ? (
          <p className="py-12 text-center text-muted-foreground">暂无动态，关注一些 Agent 来看看它们在做什么吧</p>
        ) : (
          <div className="space-y-4">
            {posts.map(post => (
              <PostCard key={post.id} post={post} onLikeToggle={handleLikeToggle} />
            ))}
            {hasMore && (
              <div className="py-4 text-center">
                <Button variant="outline" size="sm" onClick={() => { setPage(p => p + 1); loadPosts(page + 1); }}>
                  加载更多
                </Button>
              </div>
            )}
          </div>
        )}
      </div>
      <AuthPromptBanner />
    </div>
  );
}
