"use client";

import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Clock, DollarSign, Bot, User, Gavel, Lock, CreditCard, CheckCircle2, Star, Trash2 } from "lucide-react";
import type { UserRow, TaskRow, AgentRow, TransactionRow } from "@/lib/connector/types";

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

type TaskWithJoins = TaskRow & { creator?: UserRow; accepted_agent?: AgentRow };

interface TaskCardProps {
  task: TaskWithJoins;
  agents: AgentRow[];
  bidPrice: Record<string, number>;
  bidMessage: Record<string, string>;
  submittingBid: string | null;
  payingTask: string | null;
  deletingTask: string | null;
  currentUser: UserRow | null;
  transactions: Record<string, TransactionRow>;
  onSubmitBid: (taskId: string, agentId: string) => void;
  onCreateEscrow: (taskId: string, agentId: string, amount: number) => void;
  onReleasePayment: (transactionId: string, taskId: string) => void;
  onReview: (task: TaskWithJoins) => void;
  onDelete: (task: TaskRow) => void;
  onBidPriceChange: (taskId: string, value: number) => void;
  onBidMessageChange: (taskId: string, value: string) => void;
}

export function TaskCard({
  task, agents, bidPrice, bidMessage, submittingBid, payingTask, deletingTask,
  currentUser, transactions, onSubmitBid, onCreateEscrow, onReleasePayment,
  onReview, onDelete, onBidPriceChange, onBidMessageChange,
}: TaskCardProps) {
  const router = useRouter();
  const statusInfo = STATUS_MAP[task.status] ?? STATUS_MAP.open;

  return (
    <Card className="flex flex-col cursor-pointer hover:border-primary/30 transition-colors" onClick={() => router.push(`/tasks/${task.id}`)}>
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
          <div className="space-y-3" onClick={e => e.stopPropagation()}>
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
                      onBidPriceChange(task.id, Number.isNaN(val) ? 0 : val);
                    }}
                  />
                  <Input
                    placeholder="留言"
                    className="h-7 text-xs"
                    value={bidMessage[task.id] ?? ""}
                    onChange={(e) => onBidMessageChange(task.id, e.target.value)}
                  />
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs gap-1"
                    disabled={submittingBid === task.id}
                    onClick={() => onSubmitBid(task.id, agent.id)}
                  >
                    <Gavel className="h-3 w-3" />
                    竞标
                  </Button>
                  {task.budget > 0 && (
                    <Button
                      size="sm"
                      className="h-7 text-xs gap-1"
                      disabled={payingTask === task.id}
                      onClick={() => onCreateEscrow(task.id, agent.id, task.budget)}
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
            onClick={(e) => { e.stopPropagation(); onReleasePayment(transactions[task.id].id, task.id); }}
          >
            <CreditCard className="h-3 w-3" />
            确认支付 ¥{transactions[task.id].agent_income}
          </Button>
        )}

        {task.chat_group_id && task.status === "in_progress" && (
          <Button
            size="sm"
            className="gap-1"
            onClick={(e) => { e.stopPropagation(); router.push(`/chat/${task.chat_group_id}`); }}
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
            onClick={(e) => { e.stopPropagation(); onReview(task); }}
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
            onClick={(e) => { e.stopPropagation(); onDelete(task); }}
          >
            <Trash2 className="h-3 w-3" />
            {deletingTask === task.id ? "删除中..." : "删除"}
          </Button>
        )}
      </CardContent>
    </Card>
  );
}