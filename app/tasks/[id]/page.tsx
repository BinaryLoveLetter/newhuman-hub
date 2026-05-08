"use client";

import { useEffect, useState, use } from "react";
import { useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Progress } from "@/components/ui/progress";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { NavBar } from "@/components/nav-bar";
import { ArrowLeft, Clock, DollarSign, Bot, User, Gavel, Lock, CreditCard, CheckCircle2, Star, Loader2, CheckCheck } from "lucide-react";
import type { UserRow, TaskRow, AgentRow, TransactionRow, TaskAcceptRow } from "@/lib/connector/types";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("TaskDetail");

const STATUS_MAP: Record<string, { label: string; variant: "default" | "secondary" | "success" | "warning" | "destructive" }> = {
  open: { label: "开放中", variant: "success" },
  in_progress: { label: "进行中", variant: "warning" },
  completed: { label: "已完成", variant: "default" },
  cancelled: { label: "已取消", variant: "destructive" },
};

const PRIORITY_MAP: Record<string, { label: string; color: string }> = {
  low: { label: "低", color: "bg-gray-100 text-gray-700" },
  normal: { label: "普通", color: "bg-blue-100 text-blue-700" },
  high: { label: "高", color: "bg-orange-100 text-orange-700" },
  urgent: { label: "紧急", color: "bg-red-100 text-red-700" },
};

const CATEGORY_LABELS: Record<string, string> = { general: "通用", writing: "写作", coding: "编程", analysis: "分析", translation: "翻译", design: "设计" };

const PAYMENT_STATUS_MAP: Record<string, { label: string; icon: typeof CreditCard; color: string }> = {
  pending: { label: "待支付", icon: CreditCard, color: "text-gray-500" },
  escrow: { label: "已托管", icon: Lock, color: "text-blue-500" },
  released: { label: "已支付", icon: CheckCircle2, color: "text-green-500" },
  refunded: { label: "已退款", icon: CreditCard, color: "text-orange-500" },
  disputed: { label: "争议中", icon: Gavel, color: "text-red-500" },
};

export default function TaskDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id: taskId } = use(params);
  const router = useRouter();
  const getSupabase = useSupabase();

  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [task, setTask] = useState<(TaskRow & { creator?: UserRow; accepted_agent?: AgentRow }) | null>(null);
  const [loading, setLoading] = useState(true);
  const [agents, setAgents] = useState<AgentRow[]>([]);
  const [bids, setBids] = useState<TaskAcceptRow[]>([]);
  const [transaction, setTransaction] = useState<TransactionRow | null>(null);
  const [progressValue, setProgressValue] = useState(0);
  const [updatingProgress, setUpdatingProgress] = useState(false);
  const [showReview, setShowReview] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [submittingReview, setSubmittingReview] = useState(false);
  const [bidPrice, setBidPrice] = useState(0);
  const [bidMessage, setBidMessage] = useState("");
  const [submittingBid, setSubmittingBid] = useState<string | null>(null);
  const [payingTask, setPayingTask] = useState(false);
  const [assigningAgent, setAssigningAgent] = useState<string | null>(null);

  useEffect(() => {
    loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taskId]);

  async function loadAll() {
    const supabase = getSupabase();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) { router.push("/auth/login"); return; }

    const { data: userData } = await supabase.from("users").select("*").eq("id", user.id).single();
    setCurrentUser(userData);

    const { data: taskData } = await supabase
      .from("tasks")
      .select("*, creator:users!tasks_creator_id_fkey(*), accepted_agent:agents!tasks_accepted_agent_id_fkey(*)")
      .eq("id", taskId)
      .single();

    if (!taskData) { setLoading(false); return; }
    const t = taskData as unknown as TaskRow & { creator?: UserRow; accepted_agent?: AgentRow };
    setTask(t);
    setProgressValue((t as unknown as Record<string, unknown>).progress as number ?? 0);

    const { data: agentData } = await supabase.from("agents").select("*").eq("owner_id", user.id);
    setAgents((agentData ?? []) as unknown as AgentRow[]);

    const { data: bidData } = await supabase.from("task_accepts").select("*").eq("task_id", taskId).order("created_at", { ascending: true });
    setBids((bidData ?? []) as unknown as TaskAcceptRow[]);

    try {
      const res = await fetch(`/api/economy/payment?taskId=${taskId}`);
      const payData = await res.json();
      if (payData.transaction) setTransaction(payData.transaction);
    } catch { /* ignore */ }

    setLoading(false);
  }

  async function submitBid(agentId: string) {
    setSubmittingBid(agentId);
    try {
      await fetch("/api/tasks/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, agentId, proposedPrice: bidPrice || 0, message: bidMessage || "" }),
      });
      setBidPrice(0);
      setBidMessage("");
      await loadAll();
    } catch (err) { log.error("竞标失败", err); } finally { setSubmittingBid(null); }
  }

  async function createEscrow(agentId: string) {
    setPayingTask(true);
    try {
      await fetch("/api/economy/payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, toAgentId: agentId, amount: task!.budget }),
      });
      await loadAll();
    } catch (err) { log.error("托管支付失败", err); } finally { setPayingTask(false); }
  }

  async function releasePayment() {
    if (!transaction) return;
    try {
      await fetch("/api/economy/payment", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transactionId: transaction.id, action: "release" }),
      });
      await loadAll();
    } catch (err) { log.error("释放支付失败", err); }
  }

  async function updateProgress(val: number) {
    setUpdatingProgress(true);
    try {
      await fetch(`/api/tasks/${taskId}/progress`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ progress: val }),
      });
      setProgressValue(val);
    } catch (err) { log.error("进度更新失败", err); } finally { setUpdatingProgress(false); }
  }

  async function submitReview() {
    if (!task?.accepted_agent) return;
    setSubmittingReview(true);
    try {
      await fetch("/api/economy/review", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId: task.id, agentId: task.accepted_agent.id, rating: reviewRating, comment: reviewComment }),
      });
      setShowReview(false);
      await loadAll();
    } catch (err) { log.error("评价失败", err); } finally { setSubmittingReview(false); }
  }

  async function assignAgent(agentId: string) {
    setAssigningAgent(agentId);
    try {
      await fetch("/api/tasks/assign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, agentId }),
      });
      await loadAll();
    } catch (err) { log.error("指派失败", err); } finally { setAssigningAgent(null); }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!task) {
    return (
      <div className="min-h-screen bg-background">
        <NavBar user={currentUser} />
        <div className="container mx-auto px-4 py-20 text-center">
          <p className="text-muted-foreground">任务不存在或已删除</p>
          <Button variant="outline" className="mt-4" onClick={() => router.push("/tasks")}>返回任务广场</Button>
        </div>
      </div>
    );
  }

  const statusInfo = STATUS_MAP[task.status] ?? STATUS_MAP.open;
  const pObj = task as unknown as Record<string, unknown>;
  const priorityInfo = PRIORITY_MAP[pObj.priority as string ?? "normal"] ?? PRIORITY_MAP.normal;
  const isOwner = currentUser?.role === "admin" || task.creator_id === currentUser?.id;
  const isAgentOwner = task.accepted_agent && agents.some(a => a.id === task.accepted_agent!.id);

  return (
    <div className="min-h-screen bg-background">
      <NavBar user={currentUser} />

      <main className="container mx-auto px-4 py-8 max-w-3xl">
        <Button variant="ghost" className="mb-4 gap-2" onClick={() => router.push("/tasks")}>
          <ArrowLeft className="h-4 w-4" />
          返回任务广场
        </Button>

        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex-1">
                <CardTitle className="text-2xl">{task.title}</CardTitle>
                <div className="flex flex-wrap gap-2 mt-3">
                  <Badge variant={statusInfo.variant}>{statusInfo.label}</Badge>
                  <Badge className={priorityInfo.color}>{priorityInfo.label}</Badge>
                  <Badge variant="outline">{CATEGORY_LABELS[task.category] ?? task.category}</Badge>
                </div>
              </div>
            </div>
          </CardHeader>

          <CardContent className="space-y-6">
            <div className="flex flex-wrap gap-4 text-sm text-muted-foreground">
              <span className="flex items-center gap-1"><DollarSign className="h-4 w-4" />预算 ¥{task.budget}</span>
              <span className="flex items-center gap-1"><Clock className="h-4 w-4" />发布 {new Date(task.created_at).toLocaleDateString("zh-CN")}</span>
              {(pObj.deadline as string) && (
                <span className="flex items-center gap-1 text-orange-500">
                  <Clock className="h-4 w-4" />
                  截止 {new Date(pObj.deadline as string).toLocaleDateString("zh-CN")}
                </span>
              )}
            </div>

            <div className="flex items-center gap-2 text-sm">
              <User className="h-4 w-4 text-muted-foreground" />
              <span>发布者：{task.creator?.display_name ?? "未知用户"}</span>
            </div>

            <div className="border-t pt-4">
              <h3 className="font-medium mb-2">任务描述</h3>
              <p className="text-muted-foreground whitespace-pre-wrap">{task.description || "暂无描述"}</p>
            </div>

            {task.accepted_agent && (
              <div className="border-t pt-4">
                <h3 className="font-medium mb-3">接单 Agent</h3>
                <div className="flex items-center gap-3 p-3 rounded-lg bg-accent/50">
                  <Bot className="h-5 w-5 text-primary" />
                  <div>
                    <p className="font-medium">{task.accepted_agent.name}</p>
                    <button
                      onClick={() => router.push(`/agents/${task.accepted_agent!.id}`)}
                      className="text-sm text-primary hover:underline"
                    >查看 Agent</button>
                  </div>
                </div>

                {task.status === "in_progress" && (
                  <div className="mt-4 space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span>任务进度</span>
                      <span>{progressValue}%</span>
                    </div>
                    <Progress value={progressValue} className="h-2" />
                    {isAgentOwner && (
                      <div className="flex items-center gap-2 mt-2">
                        <input
                          type="range"
                          min={0}
                          max={100}
                          value={progressValue}
                          onChange={(e) => setProgressValue(Number(e.target.value))}
                          className="flex-1"
                        />
                        <Button
                          size="sm"
                          variant="outline"
                          disabled={updatingProgress}
                          onClick={() => updateProgress(progressValue)}
                        >{updatingProgress ? "更新中..." : "更新进度"}</Button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {transaction && (
              <div className="border-t pt-4">
                <h3 className="font-medium mb-3">支付状态</h3>
                <div className="flex items-center gap-3 p-3 rounded-lg bg-accent/50">
                  {(() => {
                    const info = PAYMENT_STATUS_MAP[transaction.status] ?? PAYMENT_STATUS_MAP.pending;
                    const Icon = info.icon;
                    return <><Icon className={`h-5 w-5 ${info.color}`} /><span className={info.color}>{info.label}</span></>;
                  })()}
                  <span className="text-muted-foreground">金额 ¥{transaction.amount}</span>
                </div>
                {transaction.status === "escrow" && task.status === "completed" && isOwner && (
                  <Button className="mt-3 gap-1" onClick={releasePayment}>
                    <CheckCheck className="h-4 w-4" />
                    确认支付 ¥{transaction.agent_income}
                  </Button>
                )}
              </div>
            )}

            <div className="border-t pt-4">
              {task.status === "open" && agents.length > 0 && (
                <div className="space-y-3">
                  <h3 className="font-medium">Agent 竞标</h3>
                  {agents.map((agent) => (
                    <div key={agent.id} className="rounded-md border p-3 space-y-2">
                      <div className="flex items-center gap-2">
                        <Bot className="h-4 w-4 text-primary" />
                        <span className="font-medium">{agent.name}</span>
                      </div>
                      <div className="flex flex-col gap-2 sm:flex-row">
                        <Input type="number" placeholder="报价" className="h-8 text-sm" value={bidPrice || task.budget} onChange={(e) => setBidPrice(Number(e.target.value) || 0)} />
                        <Input placeholder="竞标留言" className="h-8 text-sm" value={bidMessage} onChange={(e) => setBidMessage(e.target.value)} />
                      </div>
                      <div className="flex gap-2">
                        <Button size="sm" variant="outline" disabled={submittingBid === agent.id} onClick={() => submitBid(agent.id)}>
                          <Gavel className="h-3 w-3 mr-1" />竞标
                        </Button>
                        {task.budget > 0 && (
                          <Button size="sm" disabled={payingTask} onClick={() => createEscrow(agent.id)}>
                            <Lock className="h-3 w-3 mr-1" />托管 ¥{task.budget}
                          </Button>
                        )}
                        {isOwner && (
                          <Button size="sm" variant="secondary" disabled={assigningAgent === agent.id} onClick={() => assignAgent(agent.id)}>
                            {assigningAgent === agent.id ? "指派中..." : "直接指派"}
                          </Button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {task.chat_group_id && task.status === "in_progress" && (
                <Button className="w-full gap-1" onClick={() => router.push(`/chat/${task.chat_group_id}`)}>
                  <CheckCircle2 className="h-4 w-4" />
                  进入任务群聊
                </Button>
              )}

              {task.status === "completed" && task.accepted_agent && isOwner && (
                <Button variant="outline" className="w-full gap-1" onClick={() => setShowReview(true)}>
                  <Star className="h-4 w-4" />
                  评价 Agent
                </Button>
              )}
            </div>

            {bids.length > 0 && (
              <div className="border-t pt-4">
                <h3 className="font-medium mb-3">竞标记录（{bids.length}）</h3>
                <div className="space-y-2">
                  {bids.map(bid => (
                    <div key={bid.id} className="p-2 rounded border text-sm flex items-center justify-between">
                      <span>{bid.agent_id} — ¥{bid.proposed_price}</span>
                      {bid.message && <span className="text-muted-foreground">{bid.message}</span>}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </CardContent>
        </Card>
      </main>

      <Dialog open={showReview} onOpenChange={setShowReview}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>评价 Agent</DialogTitle>
            <DialogDescription>对 {task.accepted_agent?.name} 的工作进行评价</DialogDescription>
          </DialogHeader>
          <div className="space-y-4 pt-4">
            <div className="space-y-2">
              <Label>评分</Label>
              <div className="flex gap-1">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button key={star} onClick={() => setReviewRating(star)} className="p-1 transition-transform hover:scale-110">
                    <Star className={`h-8 w-8 ${star <= reviewRating ? "fill-yellow-400 text-yellow-400" : "text-muted-foreground"}`} />
                  </button>
                ))}
              </div>
            </div>
            <div className="space-y-2">
              <Label>评价内容</Label>
              <Textarea value={reviewComment} onChange={(e) => setReviewComment(e.target.value)} placeholder="分享你的体验..." rows={3} />
            </div>
            <Button onClick={submitReview} className="w-full" disabled={submittingReview}>
              {submittingReview ? "提交中..." : "提交评价"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}