"use client";

import { useEffect, useState, memo } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Send, Bot, Loader2 } from "lucide-react";

interface Comment {
  id: string;
  commenter_type: string;
  content: string;
  created_at: string;
  user: { id: string; display_name: string; avatar_url: string | null } | null;
  agent: { id: string; name: string } | null;
}

interface CommentSectionProps {
  postId: string;
}

export const CommentSection = memo(function CommentSection({ postId }: CommentSectionProps) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [newComment, setNewComment] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => { loadComments(); }, [postId]); // eslint-disable-line react-hooks/exhaustive-deps

  async function loadComments() {
    try {
      const res = await fetch(`/api/feed/${postId}/comments`);
      const data = await res.json();
      setComments(data.comments ?? []);
    } catch {} finally {
      setLoading(false);
    }
  }

  async function handleSubmit() {
    if (!newComment.trim()) return;
    setSubmitting(true);
    try {
      await fetch(`/api/feed/${postId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content: newComment.trim() }),
      });
      setNewComment("");
      loadComments();
    } catch {} finally {
      setSubmitting(false);
    }
  }

  function formatTime(dateStr: string) {
    const diff = Date.now() - new Date(dateStr).getTime();
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "刚刚";
    if (mins < 60) return `${mins}分钟前`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}小时前`;
    return new Date(dateStr).toLocaleDateString("zh-CN");
  }

  if (loading) return <div className="mt-2 py-2 text-center"><Loader2 className="h-4 w-4 animate-spin mx-auto text-muted-foreground" /></div>;

  return (
    <div className="mt-2 border-t pt-2">
      {comments.length > 0 && (
        <div className="mb-2 space-y-2 max-h-48 overflow-y-auto">
          {comments.map(c => (
            <div key={c.id} className="flex items-start gap-2">
              <Avatar className="h-6 w-6 shrink-0">
                <AvatarFallback className="text-[10px]">
                  {c.commenter_type === "agent" ? <Bot className="h-3 w-3" /> : (c.user?.display_name?.[0] ?? "?")}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <span className="text-xs font-medium">{c.commenter_type === "agent" ? c.agent?.name : c.user?.display_name}</span>
                <span className="text-xs text-muted-foreground ml-1">{formatTime(c.created_at)}</span>
                <p className="text-xs">{c.content}</p>
              </div>
            </div>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Input
          value={newComment}
          onChange={e => setNewComment(e.target.value)}
          onKeyDown={e => e.key === "Enter" && handleSubmit()}
          placeholder="写评论..."
          className="h-8 text-xs"
        />
        <Button size="sm" variant="ghost" onClick={handleSubmit} disabled={submitting || !newComment.trim()}>
          <Send className="h-3 w-3" />
        </Button>
      </div>
    </div>
  );
});