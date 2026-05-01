"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { NavBar } from "@/components/nav-bar";
import { Send, Bot, User, ArrowLeft, Plus, Loader2 } from "lucide-react";
import type { MessageRow, UserRow, AgentRow, SessionAgentRow } from "@/lib/connector/types";
import type { TablesInsert, TablesRow } from "@/lib/supabase/database.types";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("ChatPage");

interface MessageWithSender extends MessageRow {
  sender?: UserRow | null;
  agent?: AgentRow | null;
}

export default function ChatPage() {
  const params = useParams();
  const router = useRouter();
  const groupId = params.groupId as string;
  const getSupabase = useSupabase();

  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [messages, setMessages] = useState<MessageWithSender[]>([]);
  const [groupAgents, setGroupAgents] = useState<AgentRow[]>([]);
  const [newMessage, setNewMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [groupName, setGroupName] = useState("");
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  useEffect(() => {
    const supabase = getSupabase();

    async function init() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push("/auth/login");
        return;
      }

      const { data: userData } = await supabase
        .from("users")
        .select("*")
        .eq("id", user.id)
        .single();
      setCurrentUser(userData);

      const { data: groupData } = await supabase
        .from("groups")
        .select("name")
        .eq("id", groupId)
        .single();
      if (groupData) setGroupName((groupData as TablesRow<"groups">).name);

      const { data: msgs } = await supabase
        .from("messages")
        .select("*, sender:users!messages_sender_id_fkey(*)")
        .eq("group_id", groupId)
        .order("created_at", { ascending: true });
      setMessages((msgs ?? []) as unknown as MessageWithSender[]);

      const { data: agents } = await supabase
        .from("session_agents")
        .select("*, agent:agents(*)")
        .eq("group_id", groupId);
      setGroupAgents(
        ((agents ?? []) as unknown as (SessionAgentRow & { agent: AgentRow })[])
          .map((sa) => sa.agent)
          .filter(Boolean)
      );

      setLoading(false);
      setTimeout(scrollToBottom, 100);
    }

    init();
  }, [groupId, router, scrollToBottom, getSupabase]);

  useEffect(() => {
    const supabase = getSupabase();
    const channel = supabase
      .channel(`chat-${groupId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "messages",
          filter: `group_id=eq.${groupId}`,
        },
        async (payload) => {
          const newMsg = payload.new as MessageRow;
          let sender: UserRow | null = null;

          if (newMsg.sender_id && newMsg.sender_type === "user") {
            const { data } = await supabase
              .from("users")
              .select("*")
              .eq("id", newMsg.sender_id)
              .single();
            sender = data;
          }

          setMessages((prev) => {
            if (prev.some((m) => m.id === newMsg.id)) return prev;
            return [...prev, { ...newMsg, sender }];
          });
          setTimeout(scrollToBottom, 50);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [groupId, scrollToBottom, getSupabase]);

  async function sendMessage() {
    if (!newMessage.trim() || !currentUser || sending) return;

    const supabase = getSupabase();
    setSending(true);
    const content = newMessage.trim();
    setNewMessage("");

    try {
      const { error } = await supabase.from("messages").insert(insertData("messages", {
        group_id: groupId,
        sender_id: currentUser.id,
        sender_type: "user",
        content,
        message_type: "text",
      }));

      if (error) throw error;

      const hasMention = /@agent:/.test(content);
      const shouldTriggerAgent = hasMention || groupAgents.length > 0;

      if (shouldTriggerAgent) {
        await fetch("/api/agent/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            groupId,
            content,
            senderId: currentUser.id,
            senderName: currentUser.display_name,
          }),
        });
      }
    } catch (err) {
      log.error("发送消息失败:", err);
      setNewMessage(content);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  }

  function insertAgentMention(agentId: string) {
    setNewMessage((prev) => `${prev}@agent:${agentId} `);
    inputRef.current?.focus();
  }

  function formatTime(dateStr: string) {
    return new Date(dateStr).toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex h-screen flex-col bg-background">
      <NavBar user={currentUser} />

      <div className="flex flex-1 overflow-hidden">
        <aside className="hidden w-64 border-r bg-muted/30 md:block">
          <div className="p-4">
            <h3 className="mb-3 text-sm font-semibold text-muted-foreground">
              群内智能体
            </h3>
            {groupAgents.length === 0 ? (
              <p className="text-xs text-muted-foreground">暂无智能体</p>
            ) : (
              <div className="space-y-2">
                {groupAgents.map((agent) => (
                  <div
                    key={agent.id}
                    className="flex w-full items-center gap-2 rounded-md p-2 hover:bg-accent transition-colors group"
                  >
                    <Avatar
                      className="h-8 w-8 cursor-pointer"
                      onClick={() => router.push(`/agents/${agent.id}`)}
                    >
                      <AvatarFallback className="bg-primary/10 text-primary text-xs">
                        <Bot className="h-4 w-4" />
                      </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p
                        className="truncate text-sm font-medium cursor-pointer hover:text-primary transition-colors"
                        onClick={() => router.push(`/agents/${agent.id}`)}
                      >
                        {agent.name}
                      </p>
                      <Badge
                        variant={
                          agent.status === "online"
                            ? "success"
                            : agent.status === "busy"
                              ? "warning"
                            : "secondary"
                        }
                        className="text-[10px]"
                      >
                        {agent.status === "online"
                          ? "在线"
                          : agent.status === "busy"
                            ? "忙碌"
                            : "离线"}
                      </Badge>
                    </div>
                    <button
                      onClick={() => insertAgentMention(agent.id)}
                      className="opacity-0 group-hover:opacity-100 transition-opacity text-xs text-muted-foreground hover:text-foreground shrink-0"
                      title="@提及此 Agent"
                    >
                      @
                    </button>
                  </div>
                ))}
              </div>
            )}
            <Button
              variant="outline"
              size="sm"
              className="mt-4 w-full gap-1"
              onClick={() => router.push(`/agents?groupId=${groupId}`)}
            >
              <Plus className="h-3 w-3" />
              添加 Agent
            </Button>
          </div>
        </aside>

        <div className="flex flex-1 flex-col">
          <div className="flex items-center gap-3 border-b px-4 py-3">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => router.push("/groups")}
            >
              <ArrowLeft className="h-4 w-4" />
            </Button>
            <div>
              <h2 className="font-semibold">{groupName || "群聊"}</h2>
              <p className="text-xs text-muted-foreground">
                {groupAgents.length} 个智能体 · 点击侧边栏智能体可 @提及
              </p>
            </div>
          </div>

          <ScrollArea className="flex-1 p-4" ref={scrollRef}>
            <div className="space-y-4">
              {messages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex gap-3 ${
                    msg.sender_type === "user" && msg.sender_id === currentUser?.id
                      ? "flex-row-reverse"
                      : ""
                  }`}
                >
                  <Avatar className="h-8 w-8 shrink-0">
                    <AvatarFallback
                      className={
                        msg.sender_type === "agent"
                          ? "bg-primary/10 text-primary"
                          : msg.sender_type === "system"
                            ? "bg-muted text-muted-foreground"
                            : "bg-secondary"
                      }
                    >
                      {msg.sender_type === "agent" ? (
                        <Bot className="h-4 w-4" />
                      ) : msg.sender_type === "system" ? (
                        <Bot className="h-4 w-4" />
                      ) : (
                        <User className="h-4 w-4" />
                      )}
                    </AvatarFallback>
                  </Avatar>
                  <div
                    className={`max-w-[70%] rounded-lg px-3 py-2 ${
                      msg.sender_type === "user" && msg.sender_id === currentUser?.id
                        ? "bg-primary text-primary-foreground"
                        : msg.sender_type === "agent"
                          ? "bg-primary/10 text-foreground"
                          : msg.sender_type === "system"
                            ? "bg-muted text-muted-foreground text-center w-full max-w-full"
                            : "bg-secondary"
                    }`}
                  >
                    {msg.sender_type !== "system" && (
                      <p className="mb-1 text-xs font-medium opacity-70">
                        {msg.sender_type === "agent"
                          ? (msg.agent?.name ?? "Agent")
                          : msg.sender?.display_name ?? "用户"}
                      </p>
                    )}
                    <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                    <p className="mt-1 text-[10px] opacity-50">
                      {formatTime(msg.created_at)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </ScrollArea>

          <div className="border-t p-4">
            <div className="flex gap-2">
              <Input
                ref={inputRef}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="输入消息... 使用 @agent:ID 提及智能体"
                disabled={sending}
                className="flex-1"
              />
              <Button onClick={sendMessage} disabled={sending || !newMessage.trim()}>
                <Send className="h-4 w-4" />
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
