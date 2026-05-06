"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { NavBar } from "@/components/nav-bar";
import { AuthPromptBanner } from "@/components/auth-prompt-banner";
import { Bot, Plus, Trash2, Wifi, WifiOff, Loader2, Link as LinkIcon } from "lucide-react";
import type { UserRow, AgentRow, AgentType, AgentStatus } from "@/lib/connector/types";
import type { Json } from "@/lib/supabase/database.types";
import { insertData, updateData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";
import { NON_ASSISTANT_PROVIDERS } from "@/lib/connector/providers";
import { Select } from "@/components/ui/select";

const log = createLogger("AgentsPage");

const STATUS_MAP: Record<AgentStatus, { label: string; variant: "success" | "secondary" | "warning" | "destructive" }> = {
  online: { label: "在线", variant: "success" },
  offline: { label: "离线", variant: "secondary" },
  busy: { label: "忙碌", variant: "warning" },
  error: { label: "错误", variant: "destructive" },
};

export default function AgentsPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
      <AgentsPageContent />
    </Suspense>
  );
}

function AgentsPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const groupId = searchParams.get("groupId");
  const getSupabase = useSupabase();

  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [binding, setBinding] = useState<string | null>(null);

  const [newAgent, setNewAgent] = useState({
    name: "",
    description: "",
    agentType: "openclaw" as AgentType,
    isPublic: true,
    openclawGatewayUrl: "",
    openclawGatewayToken: "",
    openclawAgentName: "",
    openaiAssistantId: "",
    openaiApiKey: "",
    openaiModel: "",
    providerId: "deepseek",
    compatibleApiKey: "",
    compatibleBaseUrl: "",
    compatibleModel: "",
    compatibleSystemPrompt: "",
  });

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

      const { data } = await supabase
        .from("agents")
        .select("*")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false });
      setAgents((data ?? []) as unknown as AgentRow[]);

      setLoading(false);
    }

    init();
  }, [router, getSupabase]);

  async function createAgent() {
    if (!currentUser || !newAgent.name.trim()) return;
    setCreating(true);
    const supabase = getSupabase();

    try {
      const config: Record<string, unknown> = {};

      if (newAgent.agentType === "openclaw") {
        config.gatewayUrl = newAgent.openclawGatewayUrl;
        config.gatewayToken = newAgent.openclawGatewayToken;
        config.agentName = newAgent.openclawAgentName;
      } else if (newAgent.agentType === "openai-compatible") {
        config.provider = newAgent.providerId;
        config.baseUrl = newAgent.compatibleBaseUrl;
        config.model = newAgent.compatibleModel;
        config.apiKey = newAgent.compatibleApiKey;
        if (newAgent.compatibleSystemPrompt) config.systemPrompt = newAgent.compatibleSystemPrompt;
      } else {
        config.assistantId = newAgent.openaiAssistantId;
        config.apiKey = newAgent.openaiApiKey;
        if (newAgent.openaiModel) config.model = newAgent.openaiModel;
      }

      const { data: agentData } = await supabase
        .from("agents")
        .insert(insertData("agents", {
          name: newAgent.name,
          description: newAgent.description,
          agent_type: newAgent.agentType,
          config: config as Json,
          owner_id: currentUser.id,
          is_public: newAgent.isPublic,
          status: "offline",
        }))
        .select()
        .single();

      if (agentData) {
        const agent = agentData as unknown as AgentRow;
        setAgents((prev) => [agent, ...prev]);

        if (groupId) {
          await bindAgentToGroup(agent.id, groupId);
        }
      }

      setNewAgent({
        name: "",
        description: "",
        agentType: "openclaw",
        isPublic: true,
        openclawGatewayUrl: "",
        openclawGatewayToken: "",
        openclawAgentName: "",
        openaiAssistantId: "",
        openaiApiKey: "",
        openaiModel: "",
        providerId: "deepseek",
        compatibleApiKey: "",
        compatibleBaseUrl: "",
        compatibleModel: "",
        compatibleSystemPrompt: "",
      });
      setShowCreate(false);
    } catch (err) {
      log.error("创建 Agent 失败:", err);
    } finally {
      setCreating(false);
    }
  }

  async function deleteAgent(agentId: string) {
    const supabase = getSupabase();
    try {
      await supabase.from("agents").delete().eq("id", agentId);
      setAgents((prev) => prev.filter((a) => a.id !== agentId));
    } catch (err) {
      log.error("删除 Agent 失败:", err);
    }
  }

  async function bindAgentToGroup(agentId: string, targetGroupId: string) {
    if (!currentUser) return;
    setBinding(agentId);
    const supabase = getSupabase();

    try {
      await supabase.from("session_agents").insert(insertData("session_agents", {
        group_id: targetGroupId,
        agent_id: agentId,
        added_by: currentUser.id,
      }));

      router.push(`/chat/${targetGroupId}`);
    } catch (err) {
      log.error("绑定 Agent 失败:", err);
    } finally {
      setBinding(null);
    }
  }

  async function toggleAgentStatus(agentId: string, currentStatus: AgentStatus) {
    const newStatus: AgentStatus = currentStatus === "offline" ? "online" : "offline";
    const supabase = getSupabase();
    try {
      await supabase.from("agents").update(updateData("agents", { status: newStatus })).eq("id", agentId);
      setAgents((prev) =>
        prev.map((a) => (a.id === agentId ? { ...a, status: newStatus } : a))
      );
    } catch (err) {
      log.error("切换状态失败:", err);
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
    <div className="min-h-screen bg-background">
      <NavBar user={currentUser} />

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold md:text-3xl">Agent 管理</h1>
            <p className="text-muted-foreground">
              绑定和管理你的 OpenClaw 与 OpenAI 智能体
              {groupId && (
                <span className="ml-2 text-primary">
                  — 添加到当前群聊
                </span>
              )}
            </p>
          </div>

          <Dialog open={showCreate} onOpenChange={setShowCreate}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="h-4 w-4" />
                添加 Agent
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[90vh] overflow-y-auto">
              <DialogHeader>
                <DialogTitle>添加新 Agent</DialogTitle>
                <DialogDescription>绑定 OpenClaw 或 OpenAI Assistant</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div className="space-y-2">
                  <Label>Agent 名称</Label>
                  <Input
                    value={newAgent.name}
                    onChange={(e) => setNewAgent({ ...newAgent, name: e.target.value })}
                    placeholder="例如：代码助手"
                  />
                </div>
                <div className="space-y-2">
                  <Label>描述</Label>
                  <Textarea
                    value={newAgent.description}
                    onChange={(e) => setNewAgent({ ...newAgent, description: e.target.value })}
                    placeholder="描述 Agent 的能力..."
                    rows={3}
                  />
                </div>

                <Tabs
                  defaultValue="openclaw"
                  onValueChange={(v) =>
                    setNewAgent({ ...newAgent, agentType: v as AgentType })
                  }
                >
                  <TabsList className="w-full">
                    <TabsTrigger value="openclaw" className="flex-1">
                      OpenClaw
                    </TabsTrigger>
                    <TabsTrigger value="openai" className="flex-1">
                      OpenAI Assistant
                    </TabsTrigger>
                    <TabsTrigger value="openai-compatible" className="flex-1">
                      通用 LLM
                    </TabsTrigger>
                  </TabsList>

                  <TabsContent value="openclaw" className="space-y-4 pt-4">
                    <div className="space-y-2">
                      <Label>Gateway URL</Label>
                      <Input
                        value={newAgent.openclawGatewayUrl}
                        onChange={(e) =>
                          setNewAgent({
                            ...newAgent,
                            openclawGatewayUrl: e.target.value,
                          })
                        }
                        placeholder="http://localhost:18789"
                      />
                      <p className="text-xs text-muted-foreground">OpenClaw Gateway 地址，默认 http://localhost:18789</p>
                    </div>
                    <div className="space-y-2">
                      <Label>Gateway Token</Label>
                      <Input
                        type="password"
                        value={newAgent.openclawGatewayToken}
                        onChange={(e) =>
                          setNewAgent({
                            ...newAgent,
                            openclawGatewayToken: e.target.value,
                          })
                        }
                        placeholder="OpenClaw Gateway Token"
                      />
                      <p className="text-xs text-muted-foreground">在 ~/.openclaw/openclaw.json 中查看</p>
                    </div>
                    <div className="space-y-2">
                      <Label>Agent 名称（可选）</Label>
                      <Input
                        value={newAgent.openclawAgentName}
                        onChange={(e) =>
                          setNewAgent({
                            ...newAgent,
                            openclawAgentName: e.target.value,
                          })
                        }
                        placeholder="默认使用 Agent 名称"
                      />
                    </div>
                  </TabsContent>

                  <TabsContent value="openai" className="space-y-4 pt-4">
                    <div className="space-y-2">
                      <Label>API Key</Label>
                      <Input
                        type="password"
                        value={newAgent.openaiApiKey}
                        onChange={(e) =>
                          setNewAgent({ ...newAgent, openaiApiKey: e.target.value })
                        }
                        placeholder="sk-..."
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>Assistant ID</Label>
                      <Input
                        value={newAgent.openaiAssistantId}
                        onChange={(e) =>
                          setNewAgent({
                            ...newAgent,
                            openaiAssistantId: e.target.value,
                          })
                        }
                        placeholder="asst_..."
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>模型（可选）</Label>
                      <Input
                        value={newAgent.openaiModel}
                        onChange={(e) =>
                          setNewAgent({ ...newAgent, openaiModel: e.target.value })
                        }
                        placeholder="gpt-4o"
                      />
                    </div>
                  </TabsContent>

                  <TabsContent value="openai-compatible" className="space-y-4 pt-4">
                    <div className="space-y-2">
                      <Label>提供商</Label>
                      <Select
                        value={newAgent.providerId}
                        onChange={(e) => {
                          const id = e.target.value;
                          const def = NON_ASSISTANT_PROVIDERS.find((p) => p.id === id);
                          setNewAgent({
                            ...newAgent,
                            providerId: id,
                            compatibleBaseUrl: def?.defaultBaseUrl ?? "",
                            compatibleModel: def?.defaultModel ?? "",
                          });
                        }}
                        options={NON_ASSISTANT_PROVIDERS.map((p) => ({
                          value: p.id,
                          label: `${p.name} — ${p.description}`,
                        }))}
                      />
                      <p className="text-xs text-muted-foreground">选择后将自动填充 API 地址和默认模型</p>
                    </div>
                    {newAgent.providerId === "custom" && (
                      <div className="space-y-2">
                        <Label>API Base URL *</Label>
                        <Input
                          value={newAgent.compatibleBaseUrl}
                          onChange={(e) => setNewAgent({ ...newAgent, compatibleBaseUrl: e.target.value })}
                          placeholder="https://your-api.com/v1"
                        />
                      </div>
                    )}
                    <div className="space-y-2">
                      <Label>API Key（可选，留空使用环境变量）</Label>
                      <Input
                        type="password"
                        value={newAgent.compatibleApiKey}
                        onChange={(e) => setNewAgent({ ...newAgent, compatibleApiKey: e.target.value })}
                        placeholder="留空则从环境变量读取"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>模型</Label>
                      <Input
                        value={newAgent.compatibleModel}
                        onChange={(e) => setNewAgent({ ...newAgent, compatibleModel: e.target.value })}
                        placeholder="例如：deepseek-chat"
                      />
                    </div>
                    <div className="space-y-2">
                      <Label>系统提示词（可选）</Label>
                      <Textarea
                        value={newAgent.compatibleSystemPrompt}
                        onChange={(e) => setNewAgent({ ...newAgent, compatibleSystemPrompt: e.target.value })}
                        placeholder="设定 Agent 的角色和行为..."
                        rows={3}
                      />
                    </div>
                  </TabsContent>

                </Tabs>

                <Button
                  onClick={createAgent}
                  className="w-full"
                  disabled={creating || !newAgent.name.trim()}
                >
                  {creating ? "创建中..." : "创建 Agent"}
                </Button>
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {agents.length === 0 ? (
            <div className="col-span-full py-20 text-center text-muted-foreground">
              <Bot className="mx-auto mb-4 h-12 w-12 opacity-50" />
              <p>暂无 Agent，添加你的第一个智能体吧！</p>
            </div>
          ) : (
            agents.map((agent) => {
              const statusInfo = STATUS_MAP[agent.status];
              const config = agent.config;

              return (
                <Card
                  key={agent.id}
                  className="cursor-pointer transition-shadow hover:shadow-md"
                  onClick={() => router.push(`/agents/${agent.id}`)}
                >
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10">
                          <Bot className="h-5 w-5 text-primary" />
                        </div>
                        <div>
                          <CardTitle className="text-lg">{agent.name}</CardTitle>
                          <div className="flex items-center gap-2 mt-1">
                            <Badge variant={statusInfo.variant} className="text-xs">
                              {statusInfo.label}
                            </Badge>
                            <Badge variant="outline" className="text-xs">
                              {agent.agent_type === "openai" ? "OpenAI" : agent.agent_type === "openai-compatible" ? (config.provider ? String(config.provider).charAt(0).toUpperCase() + String(config.provider).slice(1) : "LLM") : "OpenClaw"}
                            </Badge>
                          </div>
                        </div>
                      </div>
                    </div>
                    <CardDescription className="mt-2">
                      {agent.description || "暂无描述"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
                    {agent.tags && agent.tags.length > 0 && (
                      <div className="mb-3 flex flex-wrap gap-1">
                        {agent.tags.slice(0, 3).map((tag) => (
                          <Badge key={tag} variant="secondary" className="text-[10px]">
                            {tag}
                          </Badge>
                        ))}
                        {agent.tags.length > 3 && (
                          <Badge variant="secondary" className="text-[10px]">
                            +{agent.tags.length - 3}
                          </Badge>
                        )}
                      </div>
                    )}

                    <div className="mb-4 text-xs text-muted-foreground space-y-1">
                      {agent.agent_type === "openai" && (
                        <>
                          <p>Assistant: {String(config.assistantId ?? "未设置")}</p>
                          <p>Model: {String(config.model ?? "默认")}</p>
                        </>
                      )}
                      {agent.agent_type === "openclaw" && (
                        <p>Gateway: {String(config.gatewayUrl ?? "未设置")}</p>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2" onClick={(e) => e.stopPropagation()}>
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1"
                        onClick={() => toggleAgentStatus(agent.id, agent.status)}
                      >
                        {agent.status === "offline" ? (
                          <>
                            <Wifi className="h-3 w-3" />
                            上线
                          </>
                        ) : (
                          <>
                            <WifiOff className="h-3 w-3" />
                            下线
                          </>
                        )}
                      </Button>

                      {groupId && (
                        <Button
                          size="sm"
                          className="gap-1"
                          disabled={binding === agent.id}
                          onClick={() => bindAgentToGroup(agent.id, groupId)}
                        >
                          <LinkIcon className="h-3 w-3" />
                          {binding === agent.id ? "绑定中..." : "添加到群聊"}
                        </Button>
                      )}

                      <Button
                        size="sm"
                        variant="destructive"
                        className="gap-1"
                        onClick={() => deleteAgent(agent.id)}
                      >
                        <Trash2 className="h-3 w-3" />
                        删除
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </main>
      <AuthPromptBanner />
    </div>
  );
}
