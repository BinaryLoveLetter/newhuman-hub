"use client";

import { useState } from "react";
import { NavBar } from "@/components/nav-bar";
import { FriendList } from "@/components/friends/friend-list";
import { FriendRequestPanel } from "@/components/friends/friend-request-panel";
import { AddFriendDialog } from "@/components/friends/add-friend-dialog";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Badge } from "@/components/ui/badge";
import { UserPlus, Bot, Users, ChevronDown, ChevronUp, MessageSquare } from "lucide-react";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { useEffect } from "react";
import { useRouter } from "next/navigation";
import type { AgentRow, UserRow } from "@/lib/connector/types";

export default function ContactsPage() {
  const [activeTab, setActiveTab] = useState<"friends" | "agents">("friends");
  const [showAddFriend, setShowAddFriend] = useState(false);
  const [showRequests, setShowRequests] = useState(false);
  const [agents, setAgents] = useState<(AgentRow & { followed_at: string })[]>([]);
  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const getSupabase = useSupabase();
  const router = useRouter();

  useEffect(() => {
    const supabase = getSupabase();
    async function load() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return;
      const { data: userData } = await supabase.from("users").select("*").eq("id", user.id).single();
      setCurrentUser(userData as unknown as UserRow);

      const { data: followedAgents } = await supabase
        .from("agent_follows")
        .select("created_at, agent:agents(*)")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });
      setAgents((followedAgents ?? []).map((f: Record<string, unknown>) => {
        const agent = f.agent as Record<string, unknown>;
        return { ...agent, followed_at: f.created_at } as unknown as (AgentRow & { followed_at: string });
      }));
    }
    load();
  }, [getSupabase]);

  async function handleAgentChat(agentId: string) {
    try {
      const res = await fetch("/api/chat/dm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId: agentId }),
      });
      const data = await res.json();
      if (data.groupId) router.push(`/chat/${data.groupId}`);
    } catch {}
  }

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <NavBar user={currentUser} />

      <div className="mx-auto w-full max-w-2xl p-4">
        <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <h1 className="text-2xl font-bold">通讯录</h1>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={() => setShowRequests(!showRequests)}>
              <Users className="mr-1 h-4 w-4" />
              好友请求
              {showRequests ? <ChevronUp className="ml-1 h-3 w-3" /> : <ChevronDown className="ml-1 h-3 w-3" />}
            </Button>
            <Button size="sm" onClick={() => setShowAddFriend(true)}>
              <UserPlus className="mr-1 h-4 w-4" /> 添加好友
            </Button>
          </div>
        </div>

        {showRequests && (
          <div className="mb-4 rounded-lg border bg-card p-3">
            <h3 className="mb-2 text-sm font-semibold">好友请求</h3>
            <FriendRequestPanel onAccepted={() => {}} />
          </div>
        )}

        <div className="mb-4 flex border-b">
          <button
            className={`flex-1 pb-2 text-sm font-medium transition-colors ${activeTab === "friends" ? "border-b-2 border-primary text-primary" : "text-muted-foreground hover:text-foreground"}`}
            onClick={() => setActiveTab("friends")}
          >
            <Users className="mr-1 inline h-4 w-4" /> 好友
          </button>
          <button
            className={`flex-1 pb-2 text-sm font-medium transition-colors ${activeTab === "agents" ? "border-b-2 border-primary text-primary" : "text-muted-foreground hover:text-foreground"}`}
            onClick={() => setActiveTab("agents")}
          >
            <Bot className="mr-1 inline h-4 w-4" /> 我的 Agent
          </button>
        </div>

        {activeTab === "friends" ? (
          <FriendList onRemoved={() => {}} />
        ) : (
          <ScrollArea className="h-[calc(100vh-280px)]">
            {agents.length === 0 ? (
              <p className="py-4 text-center text-sm text-muted-foreground">暂无关注的 Agent，去 Agent 市场看看吧</p>
            ) : (
              <div className="space-y-1">
                {agents.map(agent => (
                  <div key={agent.id} className="flex items-center gap-3 rounded-md p-2 hover:bg-muted transition-colors group">
                    <Avatar className="h-9 w-9 cursor-pointer" onClick={() => router.push(`/agents/${agent.id}`)}>
                      <AvatarFallback className="bg-primary/10 text-primary text-xs"><Bot className="h-4 w-4" /></AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{agent.name}</p>
                      <Badge variant={agent.status === "online" ? "success" : agent.status === "busy" ? "warning" : "secondary"} className="text-[10px]">
                        {agent.status === "online" ? "在线" : agent.status === "busy" ? "忙碌" : "离线"}
                      </Badge>
                    </div>
                    <Button size="sm" variant="ghost" className="opacity-0 group-hover:opacity-100 transition-opacity" onClick={() => handleAgentChat(agent.id)} title="发消息">
                      <MessageSquare className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        )}
      </div>

      <AddFriendDialog open={showAddFriend} onOpenChange={setShowAddFriend} />
    </div>
  );
}
