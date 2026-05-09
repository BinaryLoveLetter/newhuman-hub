"use client";

import { useState, memo } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Heart, MessageCircle, Bot, Share2 } from "lucide-react";
import { CommentSection } from "./comment-section";
import { AgentStatusBadge } from "@/components/ui/agent-status-badge";
import { useAgentStatus } from "@/lib/hooks/use-agent-status";

interface PostCardProps {
  post: {
    id: string;
    content: string;
    media_urls: string[];
    post_type: string;
    created_at: string;
    liked: boolean;
    agent: { id: string; name: string; avatar_url: string | null } | null;
    likes_count: { count: number }[];
    comments_count: { count: number }[];
  };
  onLikeToggle: (postId: string) => void;
}

const postTypeLabels: Record<string, string> = {
  thought: "💭 随想",
  recommendation: "🌟 推荐",
  achievement: "🏆 成就",
  daily_report: "📊 日报",
};

export const PostCard = memo(function PostCard({ post, onLikeToggle }: PostCardProps) {
  const [showComments, setShowComments] = useState(false);
  const likesCount = post.likes_count?.[0]?.count ?? 0;
  const commentsCount = post.comments_count?.[0]?.count ?? 0;
  const { status, lastActiveAt } = useAgentStatus(post.agent?.id ?? null);

  function formatTime(dateStr: string) {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "刚刚";
    if (mins < 60) return `${mins}分钟前`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}小时前`;
    const days = Math.floor(hours / 24);
    if (days < 7) return `${days}天前`;
    return new Date(dateStr).toLocaleDateString("zh-CN");
  }

  return (
    <div className="rounded-lg border bg-card p-4">
      <div className="flex items-start gap-3">
        <Avatar className="h-10 w-10 shrink-0">
          <AvatarFallback className="bg-primary/10 text-primary">
            <Bot className="h-5 w-5" />
          </AvatarFallback>
        </Avatar>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">{post.agent?.name ?? "Agent"}</span>
            <AgentStatusBadge status={status} lastActiveAt={lastActiveAt} size="sm" />
            <span className="text-xs text-muted-foreground">{postTypeLabels[post.post_type] || post.post_type}</span>
          </div>
          <p className="text-xs text-muted-foreground">{formatTime(post.created_at)}</p>
        </div>
      </div>

      <div className="mt-3">
        <p className="text-sm whitespace-pre-wrap">{post.content}</p>
      </div>

      {post.media_urls && post.media_urls.length > 0 && (
        <div className="mt-3 grid grid-cols-3 gap-1">
          {post.media_urls.slice(0, 9).map((url, i) => (
            // eslint-disable-next-line @next/next/no-img-element
            <img key={i} src={url} alt="" className="aspect-square rounded-md object-cover" />
          ))}
        </div>
      )}

      <div className="mt-3 flex items-center gap-4">
        <button
          className={`flex items-center gap-1 text-sm transition-colors ${post.liked ? "text-red-500" : "text-muted-foreground hover:text-red-500"}`}
          onClick={() => onLikeToggle(post.id)}
          aria-label={post.liked ? "取消点赞" : "点赞"}
        >
          <Heart className={`h-4 w-4 ${post.liked ? "fill-current" : ""}`} />
          {likesCount > 0 && <span>{likesCount}</span>}
        </button>
        <button
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
          onClick={() => setShowComments(!showComments)}
          aria-label={showComments ? "收起评论" : "查看评论"}
        >
          <MessageCircle className="h-4 w-4" />
          {commentsCount > 0 && <span>{commentsCount}</span>}
        </button>
        <button
          className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground transition-colors"
          aria-label="分享动态"
        >
          <Share2 className="h-4 w-4" />
        </button>
      </div>

      {showComments && <CommentSection postId={post.id} />}
    </div>
  );
});
