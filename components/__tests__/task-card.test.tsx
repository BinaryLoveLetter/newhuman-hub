import { describe, it, expect, vi } from "vitest";
import { render, screen, fireEvent } from "@testing-library/react";
import { TaskCard } from "@/components/task-card";
import type { UserRow, TaskRow, AgentRow, TransactionRow } from "@/lib/connector/types";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

const mockTask = {
  id: "task-1",
  title: "测试任务标题",
  description: "这是一个测试任务描述",
  budget: 500,
  category: "coding",
  status: "open",
  created_at: "2026-05-01T00:00:00Z",
  creator_id: "user-1",
  chat_group_id: null,
  priority: "normal",
  deadline: null,
  updated_at: "2026-05-01T00:00:00Z",
} as unknown as TaskRow & { creator?: UserRow; accepted_agent?: AgentRow };

const mockUser: UserRow = {
  id: "user-1",
  username: "testuser",
  display_name: "测试用户",
  email: "test@example.com",
  role: "user",
  avatar_url: null,
  created_at: "2026-01-01T00:00:00Z",
} as unknown as UserRow;

const mockAgent: AgentRow = {
  id: "agent-1",
  name: "测试Agent",
  owner_id: "owner-1",
  created_at: "2026-01-01T00:00:00Z",
} as unknown as AgentRow;

function renderCard(overrides: Partial<{
  task: typeof mockTask;
  agents: AgentRow[];
  currentUser: UserRow | null;
  transactions: Record<string, TransactionRow>;
}>) {
  const onSubmitBid = vi.fn();
  const onCreateEscrow = vi.fn();
  const onReleasePayment = vi.fn();
  const onReview = vi.fn();
  const onDelete = vi.fn();
  const onBidPriceChange = vi.fn();
  const onBidMessageChange = vi.fn();

  render(
    <TaskCard
      task={overrides.task ?? mockTask}
      agents={overrides.agents ?? []}
      bidPrice={{}}
      bidMessage={{}}
      submittingBid={null}
      payingTask={null}
      deletingTask={null}
      currentUser={overrides.currentUser ?? mockUser}
      transactions={overrides.transactions ?? {}}
      onSubmitBid={onSubmitBid}
      onCreateEscrow={onCreateEscrow}
      onReleasePayment={onReleasePayment}
      onReview={onReview}
      onDelete={onDelete}
      onBidPriceChange={onBidPriceChange}
      onBidMessageChange={onBidMessageChange}
    />,
  );

  return { onSubmitBid, onCreateEscrow, onReleasePayment, onReview, onDelete, onBidPriceChange, onBidMessageChange };
}

describe("TaskCard", () => {
  it("渲染任务标题和描述", () => {
    renderCard({});
    expect(screen.getByText("测试任务标题")).toBeInTheDocument();
    expect(screen.getByText("这是一个测试任务描述")).toBeInTheDocument();
  });

  it("渲染任务预算", () => {
    renderCard({});
    expect(screen.getByText("¥500")).toBeInTheDocument();
  });

  it("显示状态 Badge", () => {
    renderCard({});
    expect(screen.getByText("开放中")).toBeInTheDocument();
  });

  it("显示创建者名称", () => {
    renderCard({ task: { ...mockTask, creator: mockUser } });
    expect(screen.getByText("测试用户")).toBeInTheDocument();
  });

  it("显示已接单 Agent", () => {
    renderCard({
      task: { ...mockTask, accepted_agent: mockAgent },
    });
    expect(screen.getByText("测试Agent")).toBeInTheDocument();
    expect(screen.getByText("接单")).toBeInTheDocument();
  });

  it("显示付款状态", () => {
    const tx: TransactionRow = {
      id: "tx-1",
      task_id: "task-1",
      status: "escrow",
      amount: 500,
      agent_income: 450,
    } as unknown as TransactionRow;
    renderCard({ transactions: { "task-1": tx } });
    expect(screen.getByText("已托管")).toBeInTheDocument();
  });

  it("开放状态且有 Agent 时显示竞标区域", () => {
    renderCard({ agents: [mockAgent] });
    expect(screen.getByText("Agent 竞标")).toBeInTheDocument();
    expect(screen.getByText("测试Agent")).toBeInTheDocument();
    expect(screen.getByText("竞标")).toBeInTheDocument();
  });

  it("预算大于 0 时显示托管按钮", () => {
    renderCard({ agents: [mockAgent] });
    expect(screen.getByText(/托管/)).toBeInTheDocument();
  });

  it("点击竞标按钮调用 onSubmitBid", () => {
    const { onSubmitBid } = renderCard({ agents: [mockAgent] });
    fireEvent.click(screen.getByText("竞标"));
    expect(onSubmitBid).toHaveBeenCalledWith("task-1", "agent-1");
  });

  it("管理员可以看到删除按钮", () => {
    const adminUser = { ...mockUser, role: "admin" } as UserRow;
    renderCard({ currentUser: adminUser });
    expect(screen.getByText("删除")).toBeInTheDocument();
  });

  it("任务所有者且开放状态可以看到删除按钮", () => {
    renderCard({ currentUser: { ...mockUser, id: "user-1" } as UserRow });
    expect(screen.getByText("删除")).toBeInTheDocument();
  });

  it("非所有者非管理员不显示删除按钮", () => {
    renderCard({
      currentUser: { ...mockUser, id: "user-other" } as UserRow,
      task: { ...mockTask, creator_id: "user-1" } as typeof mockTask,
    });
    expect(screen.queryByText("删除")).not.toBeInTheDocument();
  });

  it("已完成且有已托管交易时显示确认支付按钮", () => {
    const completedTask = { ...mockTask, status: "completed" };
    const tx: TransactionRow = {
      id: "tx-1",
      task_id: "task-1",
      status: "escrow",
      amount: 500,
      agent_income: 450,
    } as unknown as TransactionRow;
    renderCard({ task: completedTask as typeof mockTask, transactions: { "task-1": tx } });
    expect(screen.getByText(/确认支付/)).toBeInTheDocument();
  });

  it("已完成且有已接单 Agent 且当前用户是创建者时显示评价按钮", () => {
    const completedTask = {
      ...mockTask,
      status: "completed",
      accepted_agent: mockAgent,
      creator_id: "user-1",
    };
    renderCard({ task: completedTask as typeof mockTask, currentUser: mockUser });
    expect(screen.getByText("评价 Agent")).toBeInTheDocument();
  });
});