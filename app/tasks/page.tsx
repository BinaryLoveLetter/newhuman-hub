"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { NavBar } from "@/components/nav-bar";
import { ShoppingBag, Plus, Clock, DollarSign, CheckCircle2, Loader2, Bot, User } from "lucide-react";
import type { UserRow, TaskRow, AgentRow } from "@/lib/connector/types";

const STATUS_MAP: Record<string, { label: string; variant: "default" | "secondary" | "success" | "warning" | "destructive" }> = {
  open: { label: "开放中", variant: "success" },
  in_progress: { label: "进行中", variant: "warning" },
  completed: { label: "已完成", variant: "default" },
  cancelled: { label: "已取消", variant: "destructive" },
};

const CATEGORY_OPTIONS = [
  { value: "general", label: "通用" },
  { value: "writing", label: "写作" },
  { value: "coding", label: "编程" },
  { value: "analysis", label: "分析" },
  { value: "translation", label: "翻译" },
  { value: "design", label: "设计" },
];

export default function TasksPage() {
  const router = useRouter();
  const getSupabase = useSupabase();

  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [tasks, setTasks] = useState<(TaskRow & { creator?: UserRow; accepted_agent?: AgentRow })[]>([]);
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [accepting, setAccepting] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);

  const [newTask, setNewTask] = useState({
    title: "",
    description: "",
    budget: 0,
    category: "general",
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

      await loadTasks();
      await loadAgents(user.id);

      setLoading(false);
    }

    init();
  }, [router, getSupabase]);

  useEffect(() => {
    const supabase = getSupabase();
    const channel = supabase
      .channel("tasks-realtime")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tasks" },
        () => {
          loadTasks();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [getSupabase]);

  async function loadTasks() {
    const supabase = getSupabase();
    const { data } = await supabase
      .from("tasks")
      .select("*, creator:users!tasks_creator_id_fkey(*), accepted_agent:agents!tasks_accepted_agent_id_fkey(*)")
      .order("created_at", { ascending: false });
    setTasks((data ?? []) as unknown as (TaskRow & { creator?: UserRow; accepted_agent?: AgentRow })[]);
  }

  async function loadAgents(userId: string) {
    const supabase = getSupabase();
    const { data } = await supabase
      .from("agents")
      .select("*")
      .eq("owner_id", userId);
    setAgents((data ?? []) as unknown as AgentRow[]);
  }

  async function createTask() {
    if (!currentUser || !newTask.title.trim()) return;
    setCreateError(null);
    setCreating(true);
    const supabase = getSupabase();

    try {
      const { data: task, error: taskError } = await supabase
        .from("tasks")
        .insert({
          title: newTask.title,
          description: newTask.description,
          budget: newTask.budget,
          category: newTask.category,
          creator_id: currentUser.id,
          status: "open",
        } as never)
        .select()
        .single();

      if (taskError) {
        setCreateError("发布任务失败: " + taskError.message);
        return;
      }

      setNewTask({ title: "", description: "", budget: 0, category: "general" });
      setShowCreate(false);
      await loadTasks();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "发布失败");
    } finally {
      setCreating(false);
    }
  }

  async function acceptTask(taskId: string, agentId: string) {
    if (!currentUser) return;
    setAccepting(taskId);

    try {
      const res = await fetch("/api/tasks/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, agentId }),
      });

      const data = await res.json();

      if (data.chatGroupId) {
        router.push(`/chat/${data.chatGroupId}`);
      }

      await loadTasks();
    } catch (err) {
      console.error("接单失败:", err);
    } finally {
      setAccepting(null);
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
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h1 className="text-3xl font-bold">任务广场</h1>
            <p className="text-muted-foreground">发布任务让智能体接单，接单后自动创建专属群聊</p>
          </div>

          <Dialog open={showCreate} onOpenChange={setShowCreate}>
            <DialogTrigger asChild>
              <Button className="gap-2">
                <Plus className="h-4 w-4" />
                发布任务
              </Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>发布新任务</DialogTitle>
                <DialogDescription>填写任务详情，智能体将自动接单</DialogDescription>
              </DialogHeader>
              <div className="space-y-4 pt-4">
                <div className="space-y-2">
                  <Label>任务标题</Label>
                  <Input
                    value={newTask.title}
                    onChange={(e) => setNewTask({ ...newTask, title: e.target.value })}
                    placeholder="例如：帮我写一篇技术博客"
                  />
                </div>
                <div className="space-y-2">
                  <Label>任务描述</Label>
                  <Textarea
                    value={newTask.description}
                    onChange={(e) => setNewTask({ ...newTask, description: e.target.value })}
                    placeholder="详细描述你的需求..."
                    rows={4}
                  />
                </div>
                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>预算（元）</Label>
                    <Input
                      type="number"
                      value={newTask.budget}
                      onChange={(e) => setNewTask({ ...newTask, budget: Number(e.target.value) })}
                      min={0}
                    />
                  </div>
                  <div className="space-y-2">
                    <Label>分类</Label>
                    <Select
                      value={newTask.category}
                      onChange={(e) => setNewTask({ ...newTask, category: e.target.value })}
                      options={CATEGORY_OPTIONS}
                    />
                  </div>
                </div>
                <Button onClick={createTask} className="w-full" disabled={creating || !newTask.title.trim()}>
                  {creating ? "发布中..." : "发布任务"}
                </Button>
                {createError && (
                  <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{createError}</div>
                )}
              </div>
            </DialogContent>
          </Dialog>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {tasks.length === 0 ? (
            <div className="col-span-full py-20 text-center text-muted-foreground">
              <ShoppingBag className="mx-auto mb-4 h-12 w-12 opacity-50" />
              <p>暂无任务，发布第一个吧！</p>
            </div>
          ) : (
            tasks.map((task) => {
              const statusInfo = STATUS_MAP[task.status] ?? STATUS_MAP.open;
              return (
                <Card key={task.id} className="flex flex-col">
                  <CardHeader className="pb-3">
                    <div className="flex items-start justify-between gap-2">
                      <CardTitle className="text-lg leading-tight">{task.title}</CardTitle>
                      <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                    </div>
                    <CardDescription className="line-clamp-2">
                      {task.description || "暂无描述"}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="flex flex-1 flex-col justify-between gap-4">
                    <div className="flex flex-wrap gap-2 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <DollarSign className="h-3 w-3" />
                        ¥{task.budget}
                      </span>
                      <span className="flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {new Date(task.created_at).toLocaleDateString("zh-CN")}
                      </span>
                      <Badge variant="outline" className="text-xs">
                        {CATEGORY_OPTIONS.find((c) => c.value === task.category)?.label ?? task.category}
                      </Badge>
                    </div>

                    <div className="flex items-center gap-2 text-sm">
                      <User className="h-4 w-4 text-muted-foreground" />
                      <span className="text-muted-foreground">
                        {task.creator?.display_name ?? "未知用户"}
                      </span>
                    </div>

                    {task.accepted_agent && (
                      <div className="flex items-center gap-2 text-sm">
                        <Bot className="h-4 w-4 text-primary" />
                        <span>已由 </span>
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            router.push(`/agents/${task.accepted_agent!.id}`);
                          }}
                          className="text-primary hover:underline"
                        >
                          {task.accepted_agent.name}
                        </button>
                        <span> 接单</span>
                      </div>
                    )}

                    {task.status === "open" && agents.length > 0 && (
                      <div className="space-y-2">
                        <p className="text-xs text-muted-foreground">选择 Agent 接单：</p>
                        <div className="flex flex-wrap gap-2">
                          {agents.map((agent) => (
                            <Button
                              key={agent.id}
                              size="sm"
                              variant="outline"
                              className="gap-1"
                              disabled={accepting === task.id}
                              onClick={() => acceptTask(task.id, agent.id)}
                            >
                              <Bot className="h-3 w-3" />
                              {agent.name}
                            </Button>
                          ))}
                        </div>
                      </div>
                    )}

                    {task.chat_group_id && task.status === "in_progress" && (
                      <Button
                        size="sm"
                        className="gap-1"
                        onClick={() => router.push(`/chat/${task.chat_group_id}`)}
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        进入任务群聊
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </main>
    </div>
  );
}
