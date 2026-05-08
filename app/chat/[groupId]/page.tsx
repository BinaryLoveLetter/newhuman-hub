"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { useVirtualizer } from "@tanstack/react-virtual";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { NavBar } from "@/components/nav-bar";
import {
  Send, Bot, User, ArrowLeft, Plus, Loader2,
  Paperclip, Image as ImageIcon, X, Download, Reply, Search,
} from "lucide-react";
import { validateFile, isImageFile, formatFileSize, getFileIcon, type AttachmentMeta } from "@/lib/chat/attachment-handler";
import { VoiceRecorder } from "@/components/chat/voice-recorder";
import { VoicePlayer } from "@/components/chat/voice-player";
import type { MessageRow, UserRow, AgentRow, SessionAgentRow } from "@/lib/connector/types";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("ChatPage");

function highlightMsgSearch(text: string, query: string): React.ReactNode {
  if (!query || query.length < 1) return text;
  try {
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parts = text.split(new RegExp(`(${escaped})`, "gi"));
    return parts.map((part, i) =>
      part.toLowerCase() === query.toLowerCase()
        ? <mark key={i} className="bg-yellow-200 dark:bg-yellow-800 rounded px-0.5">{part}</mark>
        : part
    );
  } catch { return text; }
}

interface MessageWithSender extends MessageRow {
  sender?: UserRow | null;
  agent?: AgentRow | null;
}

interface QuoteInfo {
  message_id: string;
  content: string;
  sender_name: string;
}

interface ReactionInfo {
  emoji: string;
  count: number;
  userReacted: boolean;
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
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const [pendingPreview, setPendingPreview] = useState<string | null>(null);
  const [replyingTo, setReplyingTo] = useState<MessageWithSender | null>(null);
  const [lightboxImage, setLightboxImage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [reactions, setReactions] = useState<Record<string, ReactionInfo[]>>({});
  const [isDM, setIsDM] = useState(false);
  const [dmOtherUser, setDmOtherUser] = useState<UserRow | null>(null);
  const [msgSearchOpen, setMsgSearchOpen] = useState(false);
  const [msgSearchQuery, setMsgSearchQuery] = useState("");
  const [msgSearchResults, setMsgSearchResults] = useState<Array<{ id: string; content: string; sender_type: string; sender_id: string; created_at: string; groupId: string; groupName: string; groupAvatar: string | null; score: number }>>([]);
  const [msgSearchLoading, setMsgSearchLoading] = useState(false);
  const [msgSearchTotal, setMsgSearchTotal] = useState(0);
  const msgSearchDebounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const imageInputRef = useRef<HTMLInputElement>(null);

  const virtualizer = useVirtualizer({
    count: messages.length,
    getScrollElement: () => scrollRef.current,
    estimateSize: () => 80,
    overscan: 10,
    getItemKey: (index) => messages[index]?.id ?? index,
  });

  const scrollToBottom = useCallback(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, []);

  const searchMessages = useCallback(async (q: string) => {
    if (!q.trim()) { setMsgSearchResults([]); setMsgSearchTotal(0); return; }
    setMsgSearchLoading(true);
    try {
      const res = await fetch(`/api/search/messages?q=${encodeURIComponent(q)}&groupId=${groupId}&limit=20`);
      if (res.ok) {
        const data = await res.json();
        setMsgSearchResults(data.messages ?? []);
        setMsgSearchTotal(data.total ?? 0);
      }
    } catch { setMsgSearchResults([]); setMsgSearchTotal(0); } finally { setMsgSearchLoading(false); }
  }, [groupId]);

  const userCacheRef = useRef<Map<string, UserRow>>(new Map());

  useEffect(() => {
    const supabase = getSupabase();

    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/auth/login"); return; }

      const { data: userData } = await supabase.from("users").select("*").eq("id", user.id).single();
      setCurrentUser(userData);

      const { data: groupData } = await supabase.from("groups").select("name, group_type").eq("id", groupId).single();
      if (groupData) {
        const g = groupData as { name: string; group_type: string };
        setGroupName(g.name);
        setIsDM(g.group_type === "dm");
      }

      const { data: msgs } = await supabase
        .from("messages")
        .select("*, sender:users!messages_sender_id_fkey(*)")
        .eq("group_id", groupId)
        .order("created_at", { ascending: true });
      setMessages((msgs ?? []) as unknown as MessageWithSender[]);

      if ((groupData as unknown as { group_type: string } | null)?.group_type === "dm") {
        const { data: dmData } = await supabase
          .from("direct_chats")
          .select("user1_id, user2_id")
          .eq("group_id", groupId)
          .single();
        if (dmData) {
          const dm = dmData as { user1_id: string; user2_id: string };
          const otherId = dm.user1_id === user.id ? dm.user2_id : dm.user1_id;
          const { data: otherUser } = await supabase.from("users").select("*").eq("id", otherId).single();
          setDmOtherUser(otherUser as unknown as UserRow);
        }
      } else {
        const { data: agents } = await supabase
          .from("session_agents")
          .select("*, agent:agents(*)")
          .eq("group_id", groupId);
        setGroupAgents(
          ((agents ?? []) as unknown as (SessionAgentRow & { agent: AgentRow })[])
            .map(sa => sa.agent).filter(Boolean)
        );
      }

      await loadReactions(supabase, user.id);

      setLoading(false);
      setTimeout(scrollToBottom, 100);
    }
    init();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, router, scrollToBottom, getSupabase]);

  useEffect(() => {
    const supabase = getSupabase();
    const channel = supabase
      .channel(`chat-${groupId}`)
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "messages",
        filter: `group_id=eq.${groupId}`,
      }, async (payload) => {
        const newMsg = payload.new as MessageRow;
        let sender: UserRow | null = null;
        if (newMsg.sender_id && newMsg.sender_type === "user") {
          const cached = userCacheRef.current.get(newMsg.sender_id);
          if (cached) {
            sender = cached;
          } else {
            const { data } = await supabase.from("users").select("id, display_name, username, avatar_url").eq("id", newMsg.sender_id).single();
            sender = data as unknown as UserRow;
            if (sender) userCacheRef.current.set(newMsg.sender_id, sender);
          }
        }
        setMessages(prev => {
          if (prev.some(m => m.id === newMsg.id)) return prev;
          return [...prev, { ...newMsg, sender }];
        });
        setTimeout(scrollToBottom, 50);
      })
      .on("postgres_changes", {
        event: "INSERT", schema: "public", table: "message_reactions",
      }, () => {
        if (currentUser) loadReactions(supabase, currentUser.id);
      })
      .on("postgres_changes", {
        event: "DELETE", schema: "public", table: "message_reactions",
      }, () => {
        if (currentUser) loadReactions(supabase, currentUser.id);
      })
      .subscribe();
    return () => { supabase.removeChannel(channel); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [groupId, scrollToBottom, getSupabase, currentUser]);

  function handleFileSelect(file: File) {
    const validation = validateFile(file);
    if (!validation.valid) { alert(validation.error); return; }
    setPendingFile(file);
    if (isImageFile(file)) {
      const reader = new FileReader();
      reader.onload = e => setPendingPreview(e.target?.result as string);
      reader.readAsDataURL(file);
    } else {
      setPendingPreview(null);
    }
  }

  function handlePaste(e: React.ClipboardEvent) {
    const items = e.clipboardData.items;
    for (const item of items) {
      if (item.type.startsWith("image/")) {
        e.preventDefault();
        const file = item.getAsFile();
        if (file) handleFileSelect(file);
        return;
      }
    }
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFileSelect(file);
  }

  function clearPending() {
    setPendingFile(null);
    setPendingPreview(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (imageInputRef.current) imageInputRef.current.value = "";
  }

  async function uploadAttachment(): Promise<AttachmentMeta | null> {
    if (!pendingFile) return null;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append("file", pendingFile);
      formData.append("groupId", groupId);
      const res = await fetch("/api/chat/upload", { method: "POST", body: formData });
      if (!res.ok) {
        const data = await res.json();
        alert(data.error || "上传失败");
        return null;
      }
      const data = await res.json();
      return data.attachment as AttachmentMeta;
    } finally {
      setUploading(false);
    }
  }

  async function sendVoiceMessage(blob: Blob, duration: number) {
    if (!currentUser || sending) return;
    setSending(true);
    try {
      const supabase = getSupabase();
      const formData = new FormData();
      formData.append("file", blob, `voice-${Date.now()}.webm`);
      formData.append("groupId", groupId);
      const uploadRes = await fetch("/api/chat/upload", { method: "POST", body: formData });
      if (!uploadRes.ok) { alert("语音上传失败"); return; }
      const uploadData = await uploadRes.json();
      const audioUrl = (uploadData.attachment as AttachmentMeta).url;

      let transcript = "";
      try {
        const sttFormData = new FormData();
        sttFormData.append("file", blob, "voice.webm");
        const sttRes = await fetch("/api/voice/stt", { method: "POST", body: sttFormData });
        if (sttRes.ok) { const sttData = await sttRes.json(); transcript = sttData.text || ""; }
      } catch {}

      const metadata: Record<string, unknown> = {};
      metadata.audio_url = audioUrl;
      metadata.duration = duration;
      if (transcript) metadata.transcript = transcript;

      const { error } = await supabase.from("messages").insert(insertData("messages", {
        group_id: groupId,
        sender_id: currentUser.id,
        sender_type: "user",
        content: transcript || "[语音消息]",
        message_type: "voice",
        metadata: metadata as Record<string, never>,
      }));
      if (error) throw error;
    } catch { alert("发送语音失败"); } finally { setSending(false); }
  }

  async function sendMessage() {
    if (!currentUser || sending) return;
    if (!newMessage.trim() && !pendingFile) return;

    const supabase = getSupabase();
    setSending(true);

    try {
      let attachment: AttachmentMeta | null = null;
      if (pendingFile) {
        attachment = await uploadAttachment();
        if (pendingFile && !attachment) { setSending(false); return; }
      }

      const isImage = attachment?.type === "image";
      const isFile = attachment?.type === "file";
      const metadata: Record<string, unknown> = {};

      if (attachment) {
        metadata.attachments = [attachment];
      }

      if (replyingTo) {
        metadata.quote = {
          message_id: replyingTo.id,
          content: replyingTo.content.slice(0, 100),
          sender_name: replyingTo.sender_type === "agent"
            ? (replyingTo.agent?.name ?? "Agent")
            : (replyingTo.sender?.display_name ?? "用户"),
        };
      }

      const content = newMessage.trim() || (isImage ? "[图片]" : isFile ? attachment!.file_name : "");

      const { data: insertedMsg, error } = await supabase.from("messages").insert(insertData("messages", {
        group_id: groupId,
        sender_id: currentUser.id,
        sender_type: "user",
        content,
        message_type: isImage ? "image" : isFile ? "file" : "text",
        metadata: metadata as Record<string, never>,
      })).select("id").single();

      if (error) throw error;

      if (replyingTo && insertedMsg) {
        await supabase.from("message_quotes").insert(insertData("message_quotes", {
          message_id: (insertedMsg as { id: string }).id,
          quoted_message_id: replyingTo.id,
        }));
      }

      setNewMessage("");
      clearPending();
      setReplyingTo(null);

      const hasMention = /@agent:/.test(content);
      const shouldTriggerAgent = hasMention || groupAgents.length > 0;

      if (shouldTriggerAgent) {
        await fetch("/api/agent/chat", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            groupId, content,
            senderId: currentUser.id,
            senderName: currentUser.display_name,
          }),
        });
      }
    } catch (err) {
      log.error("发送消息失败:", err);
    } finally {
      setSending(false);
      inputRef.current?.focus();
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); sendMessage(); }
  }

  function insertAgentMention(agentId: string) {
    setNewMessage(prev => `${prev}@agent:${agentId} `);
    inputRef.current?.focus();
  }

  function formatTime(dateStr: string) {
    return new Date(dateStr).toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit" });
  }

  function getAttachments(msg: MessageWithSender): AttachmentMeta[] {
    const meta = msg.metadata as Record<string, unknown> | null;
    if (!meta?.attachments) return [];
    return meta.attachments as AttachmentMeta[];
  }

  function getQuote(msg: MessageWithSender): QuoteInfo | null {
    const meta = msg.metadata as Record<string, unknown> | null;
    if (!meta?.quote) return null;
    return meta.quote as QuoteInfo;
  }

  async function loadReactions(supabase: ReturnType<typeof getSupabase>, userId: string) {
    const msgIds = messages.map(m => m.id);
    if (msgIds.length === 0) return;

    const { data: reactionRows } = await supabase
      .from("message_reactions")
      .select("message_id, emoji, user_id")
      .in("message_id", msgIds);

    if (!reactionRows) return;

    const grouped: Record<string, ReactionInfo[]> = {};
    for (const r of reactionRows as { message_id: string; emoji: string; user_id: string }[]) {
      if (!grouped[r.message_id]) grouped[r.message_id] = [];
      const existing = grouped[r.message_id].find(ri => ri.emoji === r.emoji);
      if (existing) {
        existing.count++;
        if (r.user_id === userId) existing.userReacted = true;
      } else {
        grouped[r.message_id].push({
          emoji: r.emoji,
          count: 1,
          userReacted: r.user_id === userId,
        });
      }
    }
    setReactions(grouped);
  }

  async function toggleReaction(msgId: string, emoji: string) {
    if (!currentUser) return;
    const supabase = getSupabase();
    const { data: existing } = await supabase
      .from("message_reactions")
      .select("id")
      .eq("message_id", msgId)
      .eq("user_id", currentUser.id)
      .eq("emoji", emoji)
      .maybeSingle();
    if (existing) {
      await supabase.from("message_reactions").delete().eq("id", (existing as { id: string }).id);
    } else {
      await supabase.from("message_reactions").insert(insertData("message_reactions", {
        message_id: msgId, user_id: currentUser.id, emoji,
      }));
    }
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
      <div className="hidden md:block">
        <NavBar user={currentUser} />
      </div>

      <div className="flex flex-1 overflow-hidden">
        <aside className="hidden w-64 border-r bg-muted/30 md:block">
          <div className="p-4">
            {isDM ? (
              <>
                <h3 className="mb-3 text-sm font-semibold text-muted-foreground">私聊对象</h3>
                {dmOtherUser ? (
                  <div className="flex items-center gap-3 rounded-md p-2 bg-accent/50">
                    <Avatar className="h-10 w-10">
                      <AvatarFallback>{dmOtherUser.display_name[0]}</AvatarFallback>
                    </Avatar>
                    <div className="flex-1 min-w-0">
                      <p className="truncate text-sm font-medium">{dmOtherUser.display_name}</p>
                      <p className="text-xs text-muted-foreground">@{dmOtherUser.username}</p>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground">加载中...</p>
                )}
              </>
            ) : (
              <>
                <h3 className="mb-3 text-sm font-semibold text-muted-foreground">群内智能体</h3>
                {groupAgents.length === 0 ? (
                  <p className="text-xs text-muted-foreground">暂无智能体</p>
                ) : (
                  <div className="space-y-2">
                    {groupAgents.map(agent => (
                      <div key={agent.id} className="flex w-full items-center gap-2 rounded-md p-2 hover:bg-accent transition-colors group">
                        <Avatar className="h-8 w-8 cursor-pointer" onClick={() => router.push(`/agents/${agent.id}`)}>
                          <AvatarFallback className="bg-primary/10 text-primary text-xs"><Bot className="h-4 w-4" /></AvatarFallback>
                        </Avatar>
                        <div className="flex-1 min-w-0">
                          <p className="truncate text-sm font-medium cursor-pointer hover:text-primary transition-colors" onClick={() => router.push(`/agents/${agent.id}`)}>{agent.name}</p>
                          <Badge variant={agent.status === "online" ? "success" : agent.status === "busy" ? "warning" : "secondary"} className="text-[10px]">
                            {agent.status === "online" ? "在线" : agent.status === "busy" ? "忙碌" : "离线"}
                          </Badge>
                        </div>
                        <button onClick={() => insertAgentMention(agent.id)} className="opacity-0 group-hover:opacity-100 transition-opacity text-xs text-muted-foreground hover:text-foreground shrink-0" title="@提及此 Agent">@</button>
                      </div>
                    ))}
                  </div>
                )}
                <Button variant="outline" size="sm" className="mt-4 w-full gap-1" onClick={() => router.push(`/agents?groupId=${groupId}`)}>
                  <Plus className="h-3 w-3" /> 添加 Agent
                </Button>
              </>
            )}
          </div>
        </aside>

        <div className="flex flex-1 flex-col" onDrop={handleDrop} onDragOver={e => e.preventDefault()}>
          <div className="flex items-center gap-3 border-b px-4 py-3">
            <Button variant="ghost" size="icon" onClick={() => router.push(isDM ? "/contacts" : "/messages")}><ArrowLeft className="h-4 w-4" /></Button>
            <div className="flex-1">
              <h2 className="font-semibold">{isDM ? (dmOtherUser?.display_name ?? "私聊") : (groupName || "群聊")}</h2>
              <p className="text-xs text-muted-foreground">
                {isDM ? `@${dmOtherUser?.username ?? ""}` : `${groupAgents.length} 个智能体 · 点击侧边栏智能体可 @提及`}
              </p>
            </div>
            <Button variant="ghost" size="icon" onClick={() => setMsgSearchOpen(o => !o)} title="搜索消息"><Search className="h-4 w-4" /></Button>
          </div>

          {msgSearchOpen && (
            <div className="border-b px-4 py-2 space-y-2">
              <div className="flex items-center gap-2">
                <Search className="h-4 w-4 text-muted-foreground shrink-0" />
                <input
                  value={msgSearchQuery}
                  onChange={e => {
                    setMsgSearchQuery(e.target.value);
                    if (msgSearchDebounceRef.current) clearTimeout(msgSearchDebounceRef.current);
                    msgSearchDebounceRef.current = setTimeout(() => searchMessages(e.target.value), 300);
                  }}
                  placeholder="搜索聊天消息..."
                  className="flex-1 border-0 outline-none bg-transparent text-sm"
                  autoFocus
                />
                {msgSearchLoading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
                <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => { setMsgSearchOpen(false); setMsgSearchQuery(""); setMsgSearchResults([]); }}><X className="h-3.5 w-3.5" /></Button>
              </div>
              {msgSearchResults.length > 0 && (
                <div className="max-h-60 overflow-y-auto space-y-1">
                  {msgSearchResults.map((m, i) => (
                    <div
                      key={m.id}
                      className="flex items-start gap-2 p-2 rounded hover:bg-accent cursor-pointer text-sm"
                      onClick={() => {
                        const msgIndex = messages.findIndex(msg => msg.id === m.id);
                        if (msgIndex >= 0) virtualizer.scrollToIndex(msgIndex, { align: "center" });
                        setMsgSearchOpen(false);
                        setMsgSearchQuery("");
                        setMsgSearchResults([]);
                      }}
                    >
                      <span className="text-[10px] text-muted-foreground shrink-0 w-6 text-right">{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs text-muted-foreground">{new Date(m.created_at).toLocaleString()}</p>
                        <p className="line-clamp-2">{highlightMsgSearch(m.content, msgSearchQuery)}</p>
                      </div>
                    </div>
                  ))}
                  {msgSearchTotal > 20 && (
                    <p className="text-xs text-muted-foreground text-center py-1">共 {msgSearchTotal} 条结果，显示前 20 条</p>
                  )}
                </div>
              )}
              {!msgSearchLoading && msgSearchQuery.trim() && msgSearchResults.length === 0 && (
                <p className="text-xs text-muted-foreground text-center py-2">未找到相关消息</p>
              )}
            </div>
          )}

          <div className="flex-1 overflow-auto p-4" ref={scrollRef}>
            <div style={{ height: `${virtualizer.getTotalSize()}px`, width: "100%", position: "relative" }}>
              {virtualizer.getVirtualItems().map(virtualItem => {
                const msg = messages[virtualItem.index];
                if (!msg) return null;
                const attachments = getAttachments(msg);
                const quote = getQuote(msg);
                const isOwn = msg.sender_type === "user" && msg.sender_id === currentUser?.id;

                return (
                  <div
                    key={msg.id}
                    style={{
                      position: "absolute",
                      top: 0,
                      left: 0,
                      width: "100%",
                      transform: `translateY(${virtualItem.start}px)`,
                    }}
                    data-index={virtualItem.index}
                    ref={virtualizer.measureElement}
                  >
                    <div className={`flex gap-3 pb-4 ${isOwn ? "flex-row-reverse" : ""}`}>
                      <Avatar className="h-8 w-8 shrink-0">
                        <AvatarFallback className={msg.sender_type === "agent" ? "bg-primary/10 text-primary" : msg.sender_type === "system" ? "bg-muted text-muted-foreground" : "bg-secondary"}>
                          {msg.sender_type === "agent" || msg.sender_type === "system" ? <Bot className="h-4 w-4" /> : <User className="h-4 w-4" />}
                        </AvatarFallback>
                      </Avatar>
                      <div className={`max-w-[85%] md:max-w-[70%] ${isOwn ? "items-end" : "items-start"} flex flex-col gap-1`}>
                        <div className={`rounded-lg px-3 py-2 ${isOwn ? "bg-primary text-primary-foreground" : msg.sender_type === "agent" ? "bg-primary/10 text-foreground" : msg.sender_type === "system" ? "bg-muted text-muted-foreground text-center w-full max-w-full" : "bg-secondary"}`}>
                          {msg.sender_type !== "system" && (
                            <p className="mb-1 text-xs font-medium opacity-70">
                              {msg.sender_type === "agent" ? (msg.agent?.name ?? "Agent") : msg.sender?.display_name ?? "用户"}
                            </p>
                          )}

                          {quote && (
                            <div className={`mb-2 border-l-2 pl-2 text-xs opacity-70 ${isOwn ? "border-primary-foreground/30" : "border-primary/30"}`}>
                              <p className="font-medium">{quote.sender_name}</p>
                              <p className="truncate">{quote.content}</p>
                            </div>
                          )}

                          {attachments.map((att, i) => (
                            att.type === "image" ? (
                              <div key={i} className="mb-2 cursor-pointer" onClick={() => setLightboxImage(att.url)}>
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={att.thumbnail_url ?? att.url} alt={att.file_name} className="max-w-full max-h-64 rounded object-contain" />
                              </div>
                            ) : (
                              <div key={i} className={`mb-2 flex items-center gap-2 rounded p-2 ${isOwn ? "bg-primary-foreground/10" : "bg-background/50"}`}>
                                <span className="text-lg">{getFileIcon(att.mime_type)}</span>
                                <div className="flex-1 min-w-0">
                                  <p className="text-sm font-medium truncate">{att.file_name}</p>
                                  <p className="text-xs opacity-60">{formatFileSize(att.file_size)}</p>
                                </div>
                                <a href={att.url} download target="_blank" rel="noopener noreferrer" className="shrink-0">
                                  <Download className="h-4 w-4 opacity-60 hover:opacity-100" />
                                </a>
                              </div>
                            )
                          ))}

                          {msg.content && msg.message_type !== "image" && msg.message_type !== "file" && msg.message_type !== "voice" && (
                            <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                          )}
                          {msg.message_type === "image" && msg.content !== "[图片]" && (
                            <p className="text-sm whitespace-pre-wrap">{msg.content}</p>
                          )}
                          {msg.message_type === "voice" && (() => {
                            const meta = msg.metadata as Record<string, unknown> | undefined;
                            const audioUrl = meta?.audio_url as string | undefined;
                            const duration = (meta?.duration as number) || 0;
                            const transcript = meta?.transcript as string | undefined;
                            return audioUrl ? <VoicePlayer audioUrl={audioUrl} duration={duration} transcript={transcript} /> : <p className="text-sm text-muted-foreground">[语音消息]</p>;
                          })()}

                          <div className="flex items-center justify-between gap-2 mt-1">
                            <p className="text-[10px] opacity-50">{formatTime(msg.created_at)}</p>
                            <button onClick={() => setReplyingTo(msg)} className="opacity-0 hover:opacity-100 transition-opacity text-xs" title="引用回复">
                              <Reply className="h-3 w-3 opacity-40" />
                            </button>
                          </div>
                        </div>

                        <div className="flex gap-1 px-1">
                          {["👍", "❤️", "😂"].map(emoji => {
                            const msgReactions = reactions[msg.id] ?? [];
                            const reactionInfo = msgReactions.find(r => r.emoji === emoji);
                            return (
                              <button
                                key={emoji}
                                onClick={() => toggleReaction(msg.id, emoji)}
                                className={`text-xs rounded px-1.5 py-0.5 transition-colors ${
                                  reactionInfo?.userReacted
                                    ? "bg-primary/20 hover:bg-primary/30"
                                    : "hover:bg-accent"
                                }`}
                              >
                                {emoji}{reactionInfo && reactionInfo.count > 1 ? ` ${reactionInfo.count}` : ""}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {(replyingTo || pendingFile) && (
            <div className="border-t px-4 py-2 bg-muted/30 flex items-center gap-2">
              {replyingTo && (
                <div className="flex items-center gap-2 flex-1 min-w-0 text-xs text-muted-foreground">
                  <Reply className="h-3 w-3 shrink-0" />
                  <span className="truncate">回复 {replyingTo.sender_type === "agent" ? (replyingTo.agent?.name ?? "Agent") : (replyingTo.sender?.display_name ?? "用户")}：{replyingTo.content.slice(0, 50)}</span>
                  <button onClick={() => setReplyingTo(null)} className="shrink-0"><X className="h-3 w-3" /></button>
                </div>
              )}
              {pendingFile && (
                <div className="flex items-center gap-2 flex-1 min-w-0 text-xs text-muted-foreground">
                  {pendingPreview ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={pendingPreview} alt="preview" className="h-8 w-8 rounded object-cover" />
                  ) : (
                    <Paperclip className="h-3 w-3 shrink-0" />
                  )}
                  <span className="truncate">{pendingFile.name} ({formatFileSize(pendingFile.size)})</span>
                  <button onClick={clearPending} className="shrink-0"><X className="h-3 w-3" /></button>
                </div>
              )}
            </div>
          )}

          <div className="border-t p-2 md:p-4">
            <div className="flex gap-1 md:gap-2 items-center">
              <input ref={fileInputRef} type="file" className="hidden" accept=".pdf,.txt,.md,.csv,.json,.js,.ts,.py,.zip" onChange={e => { if (e.target.files?.[0]) handleFileSelect(e.target.files[0]); }} />
              <input ref={imageInputRef} type="file" className="hidden" accept="image/jpeg,image/png,image/gif,image/webp" onChange={e => { if (e.target.files?.[0]) handleFileSelect(e.target.files[0]); }} />
              <VoiceRecorder onRecorded={sendVoiceMessage} disabled={sending || uploading} />
              <Button variant="ghost" size="icon" className="shrink-0" onClick={() => fileInputRef.current?.click()} disabled={sending} title="上传文件">
                <Paperclip className="h-4 w-4" />
              </Button>
              <Button variant="ghost" size="icon" className="shrink-0" onClick={() => imageInputRef.current?.click()} disabled={sending} title="上传图片">
                <ImageIcon className="h-4 w-4" />
              </Button>
              <Input
                ref={inputRef}
                value={newMessage}
                onChange={e => setNewMessage(e.target.value)}
                onKeyDown={handleKeyDown}
                onPaste={handlePaste}
                placeholder="输入消息... 使用 @agent:ID 提及智能体"
                disabled={sending || uploading}
                className="flex-1"
              />
              <Button onClick={sendMessage} disabled={sending || uploading || (!newMessage.trim() && !pendingFile)}>
                {sending || uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              </Button>
            </div>
          </div>
        </div>
      </div>

      {lightboxImage && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center" onClick={() => setLightboxImage(null)}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={lightboxImage} alt="full" className="max-w-[90vw] max-h-[90vh] object-contain" />
          <button className="absolute top-4 right-4 text-white" onClick={() => setLightboxImage(null)}><X className="h-6 w-6" /></button>
        </div>
      )}
    </div>
  );
}
