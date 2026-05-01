"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ScrollArea } from "@/components/ui/scroll-area";
import { UserCheck, X, Loader2 } from "lucide-react";

interface FriendRequest {
  id: string;
  requester_id: string;
  message: string;
  created_at: string;
  requester: {
    id: string;
    display_name: string;
    avatar_url: string | null;
  };
}

interface FriendRequestPanelProps {
  onAccepted?: () => void;
}

export function FriendRequestPanel({ onAccepted }: FriendRequestPanelProps) {
  const [requests, setRequests] = useState<FriendRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [processing, setProcessing] = useState<string | null>(null);

  useEffect(() => { loadRequests(); }, []);

  async function loadRequests() {
    try {
      const res = await fetch("/api/friends?action=pending");
      const data = await res.json();
      setRequests(data.requests ?? []);
    } catch {} finally {
      setLoading(false);
    }
  }

  async function handleAccept(id: string) {
    setProcessing(id);
    try {
      await fetch("/api/friends", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendshipId: id, action: "accept" }),
      });
      setRequests(prev => prev.filter(r => r.id !== id));
      onAccepted?.();
    } catch {} finally {
      setProcessing(null);
    }
  }

  async function handleReject(id: string) {
    setProcessing(id);
    try {
      await fetch("/api/friends", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ friendshipId: id, action: "reject" }),
      });
      setRequests(prev => prev.filter(r => r.id !== id));
    } catch {} finally {
      setProcessing(null);
    }
  }

  if (loading) return <div className="py-4 text-center"><Loader2 className="h-5 w-5 animate-spin mx-auto text-muted-foreground" /></div>;

  if (requests.length === 0) return <p className="py-4 text-center text-sm text-muted-foreground">暂无好友请求</p>;

  return (
    <ScrollArea className="max-h-64">
      <div className="space-y-2">
        {requests.map(req => (
          <div key={req.id} className="flex items-center gap-3 rounded-md p-2 hover:bg-muted">
            <Avatar className="h-9 w-9">
              <AvatarFallback>{req.requester.display_name[0]}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium truncate">{req.requester.display_name}</p>
              {req.message && <p className="text-xs text-muted-foreground truncate">{req.message}</p>}
            </div>
            <div className="flex gap-1">
              <Button size="sm" variant="outline" onClick={() => handleAccept(req.id)} disabled={processing === req.id}>
                {processing === req.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <UserCheck className="h-3 w-3" />}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => handleReject(req.id)} disabled={processing === req.id}>
                <X className="h-3 w-3" />
              </Button>
            </div>
          </div>
        ))}
      </div>
    </ScrollArea>
  );
}
