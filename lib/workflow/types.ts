// ============================================================
// Phase 2: 工作流引擎类型定义
// 定义工作流、步骤、执行实例、错误恢复等核心类型
// ============================================================

import type { AgentReply, AgentType } from "@/lib/connector/types";

// ============================================================
// 工作流定义相关类型
// ============================================================

/** 工作流步骤失败策略 */
export type OnFailureStrategy = "retry" | "skip" | "abort" | "fallback";

/** 工作流执行状态 */
export type WorkflowExecutionStatus = "pending" | "running" | "completed" | "failed" | "paused";

/** 工作流步骤的 Agent 需求定义 */
export interface StepAgentRequirement {
  /** 所需能力标签，如 ["writing", "blog"] */
  capabilities: string[];
  /** 指定 Agent 框架类型，不指定则匹配任意类型 */
  agentType?: AgentType | "any";
  /** 指定 Agent ID，用于精确绑定 */
  agentId?: string;
}

/** 工作流步骤定义 */
export interface WorkflowStep {
  /** 步骤唯一标识，如 "step_1" */
  id: string;
  /** 步骤名称，如 "资料调研" */
  name: string;
  /** 执行此步骤的 Agent 需求 */
  agentRequirement: StepAgentRequirement;
  /** 输入模板，支持变量引用如 {{step_1.output}} */
  inputTemplate: string;
  /** 超时时间（秒） */
  timeout: number;
  /** 失败策略 */
  onFailure: OnFailureStrategy;
  /** 最大重试次数（onFailure 为 retry 时生效） */
  retryCount?: number;
  /** 备用 Agent 需求（onFailure 为 fallback 时生效） */
  fallbackRequirement?: StepAgentRequirement;
}

/** 工作流步骤间数据传递连接 */
export interface WorkflowConnection {
  /** 源步骤 ID */
  from: string;
  /** 目标步骤 ID */
  to: string;
  /** 数据映射：将源步骤输出映射为目标步骤输入变量 */
  dataMapping: Record<string, string>;
}

/** 工作流定义 */
export interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  steps: WorkflowStep[];
  connections: WorkflowConnection[];
  category: string;
  isTemplate: boolean;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

// ============================================================
// 工作流执行相关类型
// ============================================================

/** 单步骤执行结果 */
export interface StepResult {
  /** 步骤 ID */
  stepId: string;
  /** 执行状态 */
  status: "pending" | "running" | "completed" | "failed" | "skipped";
  /** Agent 回复内容 */
  output: string;
  /** 执行的 Agent ID */
  agentId: string | null;
  /** 执行耗时（毫秒） */
  durationMs: number;
  /** 已重试次数 */
  retryCount: number;
  /** 错误信息 */
  error: string | null;
  /** 开始时间 */
  startedAt: string | null;
  /** 完成时间 */
  completedAt: string | null;
}

/** 工作流执行实例 */
export interface WorkflowExecution {
  id: string;
  workflowId: string;
  taskId: string | null;
  status: WorkflowExecutionStatus;
  currentStep: string | null;
  stepResults: Record<string, StepResult>;
  error: WorkflowError | null;
  startedAt: string;
  completedAt: string | null;
}

/** 工作流错误信息 */
export interface WorkflowError {
  /** 出错的步骤 ID */
  stepId: string;
  /** 错误类型 */
  type: "timeout" | "agent_error" | "no_matching_agent" | "max_retries" | "internal";
  /** 错误描述 */
  message: string;
  /** 原始错误详情 */
  details?: unknown;
}

// ============================================================
// 工作流引擎事件类型
// ============================================================

/** 工作流引擎事件 */
export type WorkflowEvent =
  | { type: "execution_started"; executionId: string; workflowId: string }
  | { type: "step_started"; executionId: string; stepId: string; stepName: string }
  | { type: "step_completed"; executionId: string; stepId: string; result: StepResult }
  | { type: "step_failed"; executionId: string; stepId: string; error: WorkflowError }
  | { type: "step_skipped"; executionId: string; stepId: string; reason: string }
  | { type: "step_retrying"; executionId: string; stepId: string; retryCount: number }
  | { type: "execution_completed"; executionId: string; workflowId: string }
  | { type: "execution_failed"; executionId: string; workflowId: string; error: WorkflowError }
  | { type: "execution_paused"; executionId: string; workflowId: string }
  | { type: "execution_resumed"; executionId: string; workflowId: string };

/** 工作流引擎事件处理器 */
export type WorkflowEventHandler = (event: WorkflowEvent) => void;

// ============================================================
// 数据库行类型（对应 Supabase 表结构）
// ============================================================

/** workflows 表行类型 */
export interface WorkflowRow {
  id: string;
  name: string;
  description: string;
  steps: WorkflowStep[];
  connections: WorkflowConnection[];
  category: string;
  is_template: boolean;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

/** workflow_executions 表行类型 */
export interface WorkflowExecutionRow {
  id: string;
  workflow_id: string;
  task_id: string | null;
  status: WorkflowExecutionStatus;
  current_step: string | null;
  step_results: Record<string, StepResult>;
  error: WorkflowError | null;
  started_at: string;
  completed_at: string | null;
}

// ============================================================
// 工作流执行请求/响应类型（API 层使用）
// ============================================================

/** 创建工作流执行请求 */
export interface CreateExecutionRequest {
  workflowId: string;
  taskId?: string;
  /** 覆盖工作流中的全局上下文变量 */
  context?: Record<string, string>;
}

/** 工作流执行响应 */
export interface ExecutionResponse {
  executionId: string;
  status: WorkflowExecutionStatus;
  message: string;
}

/** 工作流模板摘要（列表展示用） */
export interface WorkflowTemplateSummary {
  id: string;
  name: string;
  description: string;
  category: string;
  stepCount: number;
}

// ============================================================
// 辅助工具类型
// ============================================================

/** 将 WorkflowRow 转换为 WorkflowDefinition */
export function workflowRowToDefinition(row: WorkflowRow): WorkflowDefinition {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    steps: row.steps,
    connections: row.connections,
    category: row.category,
    isTemplate: row.is_template,
    createdBy: row.created_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** 将 WorkflowExecutionRow 转换为 WorkflowExecution */
export function executionRowToExecution(row: WorkflowExecutionRow): WorkflowExecution {
  return {
    id: row.id,
    workflowId: row.workflow_id,
    taskId: row.task_id,
    status: row.status,
    currentStep: row.current_step,
    stepResults: row.step_results,
    error: row.error,
    startedAt: row.started_at,
    completedAt: row.completed_at,
  };
}

/** 创建空的 StepResult */
export function createEmptyStepResult(stepId: string): StepResult {
  return {
    stepId,
    status: "pending",
    output: "",
    agentId: null,
    durationMs: 0,
    retryCount: 0,
    error: null,
    startedAt: null,
    completedAt: null,
  };
}

/** 从 AgentReply 提取文本输出 */
export function extractOutputFromReply(reply: AgentReply): string {
  return reply.content || "";
}
