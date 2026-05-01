"use client";

import { useEffect, useState, useCallback } from "react";
import { NavBar } from "@/components/nav-bar";
import { PostCard } from "@/components/feed/post-card";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Loader2, RefreshCw } from "lucide-react";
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

export default function FeedPage() {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const getSupabase = useSupabase();

  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (user) supabase.from("users").select("*").eq("id", user.id).single().then(({ data }) => {
        setCurrentUser(data as unknown as UserRow);
      });
    });
  }, [getSupabase]);

  const loadPosts = useCallback(async (pageNum: number) => {
    try {
      const res = await fetch(`/api/feed?page=${pageNum}&limit=20`);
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
  }, []);

  useEffect(() => { loadPosts(1); }, [loadPosts]);

  async function handleLikeToggle(postId: string) {
    try {
      const res = await fetch(`/api/feed/${postId}/like`, { method: "POST" });
      const data = await res.json();
      setPosts(prev => prev.map(p => p.id === postId ? { ...p, liked: data.liked } : p));
    } catch {}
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
          <h1 className="text-2xl font-bold">动态</h1>
          <Button variant="outline" size="sm" onClick={handleRefresh}>
            <RefreshCw className="mr-1 h-4 w-4" /> 刷新
          </Button>
        </div>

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
    </div>
  );
}
