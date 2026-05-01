"use client";

import { useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { UserPlus, Search, Loader2 } from "lucide-react";

interface SearchResult {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string;
  friendshipStatus: string | null;
}

interface AddFriendDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AddFriendDialog({ open, onOpenChange }: AddFriendDialogProps) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [sending, setSending] = useState<string | null>(null);

  async function handleSearch() {
    if (!query.trim()) return;
    setSearching(true);
    try {
      const res = await fetch(`/api/users/search?q=${encodeURIComponent(query.trim())}`);
      const data = await res.json();
      setResults(data.users ?? []);
    } catch {
      setResults([]);
    } finally {
      setSearching(false);
    }
  }

  async function handleAddFriend(userId: string) {
    setSending(userId);
    try {
      await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ addresseeId: userId }),
      });
      setResults(prev => prev.map(u => u.id === userId ? { ...u, friendshipStatus: "pending" } : u));
    } catch {} finally {
      setSending(null);
    }
  }

  function getStatusLabel(status: string | null) {
    if (status === "accepted") return "已好友";
    if (status === "pending") return "已申请";
    if (status === "blocked") return "已屏蔽";
    return null;
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2"><UserPlus className="h-5 w-5" /> 添加好友</DialogTitle>
          <DialogDescription>搜索用户名或昵称来添加好友</DialogDescription>
        </DialogHeader>
        <div className="flex gap-2">
          <Input
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={e => e.key === "Enter" && handleSearch()}
            placeholder="输入用户名或昵称..."
          />
          <Button onClick={handleSearch} disabled={searching || !query.trim()} size="icon">
            {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
          </Button>
        </div>
        <div className="max-h-64 space-y-2 overflow-y-auto">
          {results.length === 0 && query && !searching && (
            <p className="py-4 text-center text-sm text-muted-foreground">未找到用户</p>
          )}
          {results.map(user => {
            const statusLabel = getStatusLabel(user.friendshipStatus);
            return (
              <div key={user.id} className="flex items-center gap-3 rounded-md p-2 hover:bg-muted">
                <Avatar className="h-9 w-9">
                  <AvatarFallback>{user.display_name[0]}</AvatarFallback>
                </Avatar>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{user.display_name}</p>
                  <p className="text-xs text-muted-foreground">@{user.username}</p>
                </div>
                {statusLabel ? (
                  <span className="text-xs text-muted-foreground">{statusLabel}</span>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => handleAddFriend(user.id)}
                    disabled={sending === user.id}
                  >
                    {sending === user.id ? <Loader2 className="h-3 w-3 animate-spin" /> : "添加"}
                  </Button>
                )}
              </div>
            );
          })}
        </div>
      </DialogContent>
    </Dialog>
  );
}
