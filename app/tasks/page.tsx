"use client";

import { useEffect, useState, useCallback } from "react";
import { useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { NavBar } from "@/components/nav-bar";
import { AuthPromptBanner } from "@/components/auth-prompt-banner";
import { TaskCard } from "@/components/task-card";
import { TaskCreateDialog, NewTaskForm } from "@/components/task-create-dialog";
import { ShoppingBag, Plus, Loader2, Workflow } from "lucide-react";
import type { UserRow, TaskRow, AgentRow, TaskAcceptRow, TransactionRow } from "@/lib/connector/types";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("TasksPage");

type AgentWithReputation = AgentRow & {
  agent_reputation?: Array<{
    reputation_score: number;
    avg_rating: number;
    completed_tasks: number;
  }> | {
    reputation_score: number;
    avg_rating: number;
    completed_tasks: number;
  } | null;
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
  const [createError, setCreateError] = useState<string | null>(null);

  const [newTask, setNewTask] = useState<NewTaskForm>({
    title: "", description: "", budget: 0, category: "general", priority: "normal", deadline: "",
  });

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
      .select("*, agent_reputation(*)")
      .eq("owner_id", userId);

    const mapped = (data ?? []).map((agent: AgentWithReputation) => {
      const rep = Array.isArray(agent.agent_reputation)
        ? agent.agent_reputation[0] ?? null
        : agent.agent_reputation ?? null;
      return {
        ...agent,
        agent_reputation: rep,
      };
    });

    mapped.sort((a, b) => {
      const aScore = a.agent_reputation?.reputation_score ?? 0;
      const bScore = b.agent_reputation?.reputation_score ?? 0;
      if (bScore !== aScore) return bScore - aScore;
      const aRating = a.agent_reputation?.avg_rating ?? 0;
      const bRating = b.agent_reputation?.avg_rating ?? 0;
      if (bRating !== aRating) return bRating - aRating;
      return (b.agent_reputation?.completed_tasks ?? 0) - (a.agent_reputation?.completed_tasks ?? 0);
    });

    setAgents(mapped as unknown as AgentRow[]);
  }, [getSupabase]);

  useEffect(() => {
    const supabase = getSupabase();
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push("/auth/login"); return; }
      const { data: userData } = await supabase.from("users").select("*").eq("id", user.id).single();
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
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks" }, () => loadTasks())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [getSupabase, loadTasks]);

  async function loadBidsForTask(taskId: string) {
    const supabase = getSupabase();
    const { data } = await supabase.from("task_accepts").select("*").eq("task_id", taskId).order("created_at", { ascending: true });
    setBids((prev) => ({ ...prev, [taskId]: (data ?? []) as unknown as TaskAcceptRow[] }));
  }

  async function loadTransactionForTask(taskId: string) {
    try {
      const res = await fetch(`/api/economy/payment?taskId=${taskId}`);
      const data = await res.json();
      if (data.transaction) setTransactions((prev) => ({ ...prev, [taskId]: data.transaction }));
    } catch { /* ignore */ }
  }

  async function createTask() {
    if (!currentUser || !newTask.title.trim()) return;
    setCreateError(null);
    setCreating(true);
    const supabase = getSupabase();
    try {
      const insertPayload: Record<string, unknown> = {
        title: newTask.title,
        description: newTask.description,
        budget: newTask.budget,
        category: newTask.category,
        creator_id: currentUser.id,
        status: "open",
        priority: newTask.priority,
      };
      if (newTask.deadline) insertPayload.deadline = newTask.deadline;

      const { data: task, error: taskError } = await supabase
        .from("tasks")
        .insert(insertData("tasks", insertPayload as never))
        .select()
        .single();

      if (taskError) { setCreateError("发布任务失败: " + taskError.message); return; }

      const taskRow = task as TablesInsert<"tasks"> & { id: string } | null;
      if (taskRow) {
        fetch("/api/tasks/match", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ taskId: taskRow.id }) }).catch(() => {});
      }

      setNewTask({ title: "", description: "", budget: 0, category: "general", priority: "normal", deadline: "" });
      setShowCreate(false);
      await loadTasks();
    } catch (err) {
      setCreateError(err instanceof Error ? err.message : "发布失败");
    } finally {
      setCreating(false);
    }
  }

  async function submitBid(taskId: string, agentId: string) {
    setSubmittingBid(taskId);
    try {
      await fetch("/api/tasks/accept", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ taskId, agentId, proposedPrice: bidPrice[taskId] || 0, message: bidMessage[taskId] || "" }),
      });
      setBidPrice(p => { const n = { ...p }; delete n[taskId]; return n; });
      setBidMessage(p => { const n = { ...p }; delete n[taskId]; return n; });
      await loadBidsForTask(taskId);
    } catch (err) { log.error("竞标失败:", err); } finally { setSubmittingBid(null); }
  }

  async function createEscrowPayment(taskId: string, agentId: string, amount: number) {
    if (!currentUser) return;
    setPayingTask(taskId);
    try {
      await fetch("/api/economy/payment", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ taskId, toAgentId: agentId, amount }) });
      await loadTransactionForTask(taskId);
      await loadTasks();
    } catch (err) { log.error("托管支付失败:", err); } finally { setPayingTask(null); }
  }

  async function releasePayment(transactionId: string, taskId: string) {
    try {
      await fetch("/api/economy/payment", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ transactionId, action: "release" }) });
      await loadTransactionForTask(taskId);
      await loadTasks();
    } catch (err) { log.error("释放支付失败:", err); }
  }

  async function deleteTask(taskId: string) {
    setDeletingTask(taskId);
    try {
      const res = await fetch(`/api/tasks/${taskId}`, { method: "DELETE" });
      if (res.ok) { setDeleteConfirm(null); await loadTasks(); }
    } catch (err) { log.error("删除任务失败:", err); } finally { setDeletingTask(null); }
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
              <Workflow className="h-4 w-4" />工作流模板
            </Button>
            <Button className="gap-2" onClick={() => setShowCreate(true)}>
              <Plus className="h-4 w-4" />发布任务
            </Button>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {tasks.length === 0 ? (
            <div className="col-span-full py-20 text-center text-muted-foreground">
              <ShoppingBag className="mx-auto mb-4 h-12 w-12 opacity-50" />
              <p>暂无任务，发布第一个吧！</p>
            </div>
          ) : (
            tasks.map((task) => (
              <TaskCard
                key={task.id}
                task={task}
                agents={agents}
                bidPrice={bidPrice}
                bidMessage={bidMessage}
                submittingBid={submittingBid}
                payingTask={payingTask}
                deletingTask={deletingTask}
                currentUser={currentUser}
                transactions={transactions}
                onSubmitBid={submitBid}
                onCreateEscrow={createEscrowPayment}
                onReleasePayment={releasePayment}
                onReview={(t) => { router.push(`/tasks/${t.id}`); }}
                onDelete={(t) => setDeleteConfirm(t)}
                onBidPriceChange={(tid, v) => setBidPrice(p => ({ ...p, [tid]: v }))}
                onBidMessageChange={(tid, v) => setBidMessage(p => ({ ...p, [tid]: v }))}
              />
            ))
          )}
        </div>
      </main>

      <TaskCreateDialog
        open={showCreate}
        onOpenChange={setShowCreate}
        form={newTask}
        onFormChange={setNewTask}
        creating={creating}
        error={createError}
        onCreate={createTask}
      />

      <Dialog open={!!deleteConfirm} onOpenChange={(open) => { if (!open) setDeleteConfirm(null); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>确认删除</DialogTitle>
            <DialogDescription>确定要删除任务「{deleteConfirm?.title}」吗？此操作不可撤销。</DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 pt-4">
            <Button variant="outline" onClick={() => setDeleteConfirm(null)}>取消</Button>
            <Button variant="destructive" onClick={() => deleteConfirm && deleteTask(deleteConfirm.id)} disabled={deletingTask === deleteConfirm?.id}>
              {deletingTask === deleteConfirm?.id ? "删除中..." : "确认删除"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <AuthPromptBanner />
    </div>
  );
}
