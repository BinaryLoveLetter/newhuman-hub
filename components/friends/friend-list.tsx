"use client";

import { useEffect, useState, memo } from "react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MessageSquare, UserMinus, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";

interface Friend {
  id: string;
  display_name: string;
  avatar_url: string | null;
  username: string;
  friendshipId: string;
}

interface FriendListProps {
  onRemoved?: () => void;
}

export const FriendList = memo(function FriendList({ onRemoved }: FriendListProps) {
  const [friends, setFriends] = useState<Friend[]>([]);
  const [loading, setLoading] = useState(true);
  const [removing, setRemoving] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => { loadFriends(); }, []);

  async function loadFriends() {
    try {
      const res = await fetch("/api/friends?action=list");
      const data = await res.json();
      setFriends(data.friends ?? []);
    } catch {} finally {
      setLoading(false);
    }
  }

  async function handleRemove(friendshipId: string) {
    setRemoving(friendshipId);
    try {
      await fetch("/api/friends", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendshipId, action: "remove" }),
      });
      setFriends(prev => prev.filter(f => f.friendshipId !== friendshipId));
      onRemoved?.();
    } catch {} finally {
      setRemoving(null);
    }
  }

  async function handleChat(friendId: string) {
    try {
      const res = await fetch("/api/chat/dm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: friendId }),
      });
      const data = await res.json();
      if (data.groupId) router.push(`/chat/${data.groupId}`);
    } catch {}
  }

  if (loading) return <div className="py-4 text-center"><Loader2 className="h-5 w-5 animate-spin mx-auto text-muted-foreground" /></div>;

  if (friends.length === 0) return <p className="py-4 text-center text-sm text-muted-foreground">暂无好友，点击上方按钮添加</p>;

  return (
    <ScrollArea className="flex-1">
      <div className="space-y-1">
        {friends.map(friend => (
          <div key={friend.id} className="flex items-center gap-3 rounded-md p-2 hover:bg-muted transition-colors group">
            <Avatar className="h-9 w-9">
              <AvatarFallback>{friend.display_name[0]}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{friend.display_name}</p>
              <p className="text-xs text-muted-foreground">@{friend.username}</p>
            </div>
            <div className="flex gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
              <Button size="sm" variant="ghost" onClick={() => handleChat(friend.id)} title="发消息">
                <MessageSquare className="h-3.5 w-3.5" />
              </Button>
              <Button size="sm" variant="ghost" onClick={() => handleRemove(friend.friendshipId)} disabled={removing === friend.friendshipId} title="删除好友">
                {removing === friend.friendshipId ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <UserMinus className="h-3.5 w-3.5" />}
              </Button>
            </div>
          </div>
        ))}
      </div>
    </ScrollArea>
  );
});