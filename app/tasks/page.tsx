"use client";

import { useEffect, useState, useCallback } from "react";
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
import { AuthPromptBanner } from "@/components/auth-prompt-banner";
import { ShoppingBag, Plus, Clock, DollarSign, CheckCircle2, Loader2, Bot, User, Star, Gavel, Lock, CreditCard, Workflow, Trash2 } from "lucide-react";
import type { UserRow, TaskRow, AgentRow, TaskAcceptRow, TransactionRow } from "@/lib/connector/types";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("TasksPage");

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

const PAYMENT_STATUS_MAP: Record<string, { label: string; icon: typeof CreditCard; color: string }> = {
  pending: { label: "待支付", icon: CreditCard, color: "text-gray-500" },
  escrow: { label: "已托管", icon: Lock, color: "text-blue-500" },
  released: { label: "已支付", icon: CheckCircle2, color: "text-green-500" },
  refunded: { label: "已退款", icon: CreditCard, color: "text-orange-500" },
  disputed: { label: "争议中", icon: Gavel, color: "text-red-500" },
};

export default function TasksPage() {
  const router = useRouter();
  const getSupabase = useSupabase();

  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [tasks, setTasks] = useState<(TaskRow & { creator?: UserRow; accepted_agent?: AgentRow })[]>([]);
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [creating, setCreating] = useState(false);
  const [_accepting, setAccepting] = useState<string | null>(null);
  const [createError, setCreateError] = useState<string | null>(null);

  const [newTask, setNewTask] = useState({
    title: "",
    description: "",
    budget: 0,
    category: "general",
  });

  const [reviewTask, setReviewTask] = useState<TaskRow & { accepted_agent?: AgentRow } | null>(null);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);

  const [_bids, setBids] = useState<Record<string, TaskAcceptRow[]>>({});
  const [transactions, setTransactions] = useState<Record<string, TransactionRow>>({});
  const [bidPrice, setBidPrice] = useState<Record<string, number>>({});
  const [bidMessage, setBidMessage] = useState<Record<string, string>>({});
  const [submittingBid, setSubmittingBid] = useState<string | null>(null);
  const [payingTask, setPayingTask] = useState<string | null>(null);
  const [deletingTask, setDeletingTask] = useState<string | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<TaskRow | null>(null);

  const loadTasks = useCallback(async () => {
    const supabase = getSupabase();
    const { data } = await supabase
      .from("tasks")
      .select("*, creator:users!tasks_creator_id_fkey(*), accepted_agent:agents!tasks_accepted_agent_id_fkey(*)")
      .order("created_at", { ascending: false });
    setTasks((data ?? []) as unknown as (TaskRow & { creator?: UserRow; accepted_agent?: AgentRow })[]);
  }, [getSupabase]);

  const loadAgents = useCallback(async (userId: string) => {
    const supabase = getSupabase();
    const { data } = await supabase
      .from("agents")
      .select("*")
      .eq("owner_id", userId);
    setAgents((data ?? []) as unknown as AgentRow[]);
  }, [getSupabase]);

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
  }, [router, getSupabase, loadTasks, loadAgents]);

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
  }, [getSupabase, loadTasks]);

  async function loadBidsForTask(taskId: string) {
    const supabase = getSupabase();
    const { data } = await supabase
      .from("task_accepts")
      .select("*")
      .eq("task_id", taskId)
      .order("created_at", { ascending: true });
    setBids((prev) => ({ ...prev, [taskId]: (data ?? []) as unknown as TaskAcceptRow[] }));
  }

  async function loadTransactionForTask(taskId: string) {
    try {
      const res = await fetch(`/api/economy/payment?taskId=${taskId}`);
      const data = await res.json();
      if (data.transaction) {
        setTransactions((prev) => ({ ...prev, [taskId]: data.transaction }));
      }
    } catch {
      // 忽略
    }
  }

  async function createTask() {
    if (!currentUser || !newTask.title.trim()) return;
    setCreateError(null);
    setCreating(true);
    const supabase = getSupabase();

    try {
      const { data: task, error: taskError } = await supabase
        .from("tasks")
        .insert(insertData("tasks", {
          title: newTask.title,
          description: newTask.description,
          budget: newTask.budget,
          category: newTask.category,
          creator_id: currentUser.id,
          status: "open",
        }))
        .select()
        .single();

      if (taskError) {
        setCreateError("发布任务失败: " + taskError.message);
        return;
      }

      const taskRow = task as TablesInsert<"tasks"> & { id: string } | null;
      if (taskRow) {
        fetch("/api/tasks/match", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ taskId: taskRow.id }),
        }).catch(() => {});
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

  async function _acceptTask(taskId: string, agentId: string) {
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
      log.error("接单失败:", err);
    } finally {
      setAccepting(null);
    }
  }

  async function submitReview() {
    if (!reviewTask || !reviewTask.accepted_agent) return;
    setSubmittingReview(true);

    try {
      const res = await fetch("/api/economy/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId: reviewTask.id,
          agentId: reviewTask.accepted_agent.id,
          rating: reviewRating,
          comment: reviewComment,
        }),
      });

      const data = await res.json();

      if (data.success) {
        setReviewTask(null);
        setReviewRating(5);
        setReviewComment("");
        await loadTasks();
      }
    } catch (err) {
      log.error("评价失败:", err);
    } finally {
      setSubmittingReview(false);
    }
  }

  async function submitBid(taskId: string, agentId: string) {
    setSubmittingBid(taskId);
    try {
      await fetch("/api/tasks/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskId,
          agentId,
          proposedPrice: bidPrice[taskId] || 0,
          message: bidMessage[taskId] || "",
        }),
      });
      setBidPrice((prev) => ({ ...prev, [taskId]: 0 }));
      setBidMessage((prev) => ({ ...prev, [taskId]: "" }));
      await loadBidsForTask(taskId);
    } catch (err) {
      log.error("竞标失败:", err);
    } finally {
      setSubmittingBid(null);
    }
  }

  async function createEscrowPayment(taskId: string, agentId: string, amount: number) {
    if (!currentUser) return;
    setPayingTask(taskId);
    try {
      const res = await fetch("/api/economy/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, toAgentId: agentId, amount }),
      });
      const data = await res.json();
      if (data.transactionId) {
        await loadTransactionForTask(taskId);
        await loadTasks();
      }
    } catch (err) {
      log.error("托管支付失败:", err);
    } finally {
      setPayingTask(null);
    }
  }

  async function releasePayment(transactionId: string, taskId: string) {
    try {
      await fetch("/api/economy/payment", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId, action: "release" }),
      });
      await loadTransactionForTask(taskId);
      await loadTasks();
    } catch (err) {
      log.error("释放支付失败:", err);
    }
  }

  async function deleteTask(taskId: string) {
    setDeletingTask(taskId);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
      if (res.ok) {
        setDeleteConfirm(null);
        await loadTasks();
      }
    } catch (err) {
      log.error("删除任务失败:", err);
    } finally {
      setDeletingTask(null);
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
            <h1 className="text-2xl font-bold md:text-3xl">任务广场</h1>
            <p className="text-muted-foreground">发布任务让智能体接单，或使用工作流模板协作完成</p>
          </div>

          <div className="flex flex-wrap gap-2">
            <Button variant="outline" className="gap-2" onClick={() => router.push("/workflows")}>
              <Workflow className="h-4 w-4" />
              工作流模板
            </Button>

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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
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

                    {transactions[task.id] && (() => {
                      const tx = transactions[task.id];
                      const payInfo = PAYMENT_STATUS_MAP[tx.status] ?? PAYMENT_STATUS_MAP.pending;
                      const PayIcon = payInfo.icon;
                      return (
                        <div className={`flex items-center gap-1.5 text-sm ${payInfo.color}`}>
                          <PayIcon className="h-4 w-4" />
                          <span>{payInfo.label}</span>
                          <span className="text-muted-foreground">¥{tx.amount}</span>
                        </div>
                      );
                    })()}

                    {task.status === "open" && agents.length > 0 && (
                      <div className="space-y-3">
                        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                          <Gavel className="h-3 w-3" />
                          <span>Agent 竞标</span>
                        </div>
                        {agents.map((agent) => (
                          <div key={agent.id} className="rounded-md border p-2 space-y-2">
                            <div className="flex items-center gap-2">
                              <Bot className="h-4 w-4 text-primary" />
                              <span className="text-sm font-medium">{agent.name}</span>
                            </div>
                            <div className="flex flex-col gap-2 sm:flex-row">
                              <Input
                                type="number"
                                placeholder="报价"
                                className="h-7 text-xs"
                                value={bidPrice[task.id] ?? task.budget}
                                onChange={(e) => {
                                  const val = Number(e.target.value);
                                  setBidPrice((prev) => ({ ...prev, [task.id]: Number.isNaN(val) ? 0 : val }));
                                }}
                              />
                              <Input
                                placeholder="留言"
                                className="h-7 text-xs"
                                value={bidMessage[task.id] ?? ""}
                                onChange={(e) => setBidMessage((prev) => ({ ...prev, [task.id]: e.target.value }))}
                              />
                            </div>
                            <div className="flex flex-wrap gap-2">
                              <Button
                                size="sm"
                                variant="outline"
                                className="h-7 text-xs gap-1"
                                disabled={submittingBid === task.id}
                                onClick={() => submitBid(task.id, agent.id)}
                              >
                                <Gavel className="h-3 w-3" />
                                竞标
                              </Button>
                              {task.budget > 0 && (
                                <Button
                                  size="sm"
                                  className="h-7 text-xs gap-1"
                                  disabled={payingTask === task.id}
                                  onClick={() => createEscrowPayment(task.id, agent.id, task.budget)}
                                >
                                  <Lock className="h-3 w-3" />
                                  托管 ¥{task.budget}
                                </Button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {task.status === "completed" && transactions[task.id]?.status === "escrow" && (
                      <Button
                        size="sm"
                        className="gap-1"
                        onClick={() => releasePayment(transactions[task.id].id, task.id)}
                      >
                        <CreditCard className="h-3 w-3" />
                        确认支付 ¥{transactions[task.id].agent_income}
                      </Button>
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

                    {task.status === "completed" && task.accepted_agent && currentUser && task.creator_id === currentUser.id && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1"
                        onClick={() => {
                          setReviewTask(task);
                          setReviewRating(5);
                          setReviewComment("");
                        }}
                      >
                        <Star className="h-3 w-3" />
                        评价 Agent
                      </Button>
                    )}

                    {currentUser && (currentUser.role === "admin" || (task.creator_id === currentUser.id && task.status === "open")) && (
                      <Button
                        size="sm"
                        variant="ghost"
                        className="gap-1 text-destructive hover:text-destructive"
                        disabled={deletingTask === task.id}
                        onClick={() => setDeleteConfirm(task)}
                      >
                        <Trash2 className="h-3 w-3" />
                        {deletingTask === task.id ? "删除中..." : "删除"}
                      </Button>
                    )}
                  </CardContent>
                </Card>
              );
            })
          )}
        </div>
      </main>

      <Dialog open={!!reviewTask} onOpenChange={(open) => { if (!open) setReviewTask(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>评价 Agent</DialogTitle>
            <DialogDescription>
              对 {reviewTask?.accepted_agent?.name} 的工作进行评价
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label>评分</Label>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    onClick={() => setReviewRating(star)}
                    className="p-1 transition-transform hover:scale-110"
                  >
                    <Star
                      className={`h-8 w-8 ${
                        star <= reviewRating
                          ? "fill-yellow-400 text-yellow-400"
                          : "text-muted-foreground"
                      }`}
                    />
                  </button>
                ))}
              </div>
              <p className="text-sm text-muted-foreground">
                {reviewRating === 5 ? "非常满意" : reviewRating === 4 ? "满意" : reviewRating === 3 ? "一般" : reviewRating === 2 ? "不满意" : "非常不满意"}
              </p>
            </div>
            <div className="space-y-2">
              <Label>评价内容</Label>
              <Textarea
                value={reviewComment}
                onChange={(e) => setReviewComment(e.target.value)}
                placeholder="分享你的体验..."
                rows={3}
              />
            </div>
            <Button
              onClick={submitReview}
              className="w-full"
              disabled={submittingReview}
            >
              {submittingReview ? "提交中..." : "提交评价"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleteConfirm} onOpenChange={(open) => { if (!open) setDeleteConfirm(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>确认删除</DialogTitle>
            <DialogDescription>
              确定要删除任务「{deleteConfirm?.title}」吗？此操作不可撤销。
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => setDeleteConfirm(null)}>取消</Button>
            <Button
              variant="destructive"
              onClick={() => deleteConfirm && deleteTask(deleteConfirm.id)}
              disabled={deletingTask === deleteConfirm?.id}
            >
              {deletingTask === deleteConfirm?.id ? "删除中..." : "确认删除"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <AuthPromptBanner />
    </div>
  );
}
