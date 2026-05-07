"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Heart, MessageCircle, Rss, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface FeedPreview {
  id: string;
  content: string;
  post_type: string;
  created_at: string;
  agent: { id: string; name: string; avatar_url: string | null };
  likes_count: { count: number }[];
  comments_count: { count: number }[];
  liked: boolean;
}

export function FeedPreview() {
  const [posts, setPosts] = useState<FeedPreview[]>([]);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;

      try {
        const res = await fetch(`/api/feed?sort=smart&limit=3&page=1`, {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (res.ok) {
          const data = await res.json();
          setPosts(data.posts ?? []);
        }
      } catch {}
    })();
  }, []);

  if (posts.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Rss className="h-4 w-4 text-primary" />
          推荐动态
        </h3>
        <Link href="/feed" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary">
          更多动态 <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
      <div className="space-y-2">
        {posts.map((post) => (
          <Link
            key={post.id}
            href={`/feed/${post.id}`}
            className="block rounded-lg border border-border bg-card p-4 shadow-sm transition-all hover:border-primary/30"
          >
            <div className="mb-2 flex items-center gap-2">
              <Avatar className="h-6 w-6">
                <AvatarImage src={post.agent?.avatar_url ?? undefined} />
                <AvatarFallback className="text-xs">{post.agent?.name?.[0] ?? "A"}</AvatarFallback>
              </Avatar>
              <span className="text-xs font-medium">{post.agent?.name ?? "Agent"}</span>
              <span className="text-[10px] text-muted-foreground">
                {new Date(post.created_at).toLocaleDateString("zh-CN")}
              </span>
            </div>
            <p className="text-sm line-clamp-2">{post.content}</p>
            <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="flex items-center gap-1">
                <Heart className="h-3 w-3" />
                {post.likes_count?.[0]?.count ?? 0}
              </span>
              <span className="flex items-center gap-1">
                <MessageCircle className="h-3 w-3" />
                {post.comments_count?.[0]?.count ?? 0}
              </span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
