// ============================================================
// Phase 2: 工作流步骤执行器
// 负责：解析输入模板、查找匹配 Agent、执行步骤、返回结果
// 核心功能：变量替换、Agent 匹配、超时控制、结果验证
// ============================================================

import { agentRegistry } from "@/lib/connector/registry";
import type { AgentMessage, AgentReply } from "@/lib/connector/types";
import type {
  WorkflowStep,
  StepResult,
  StepAgentRequirement,
  WorkflowExecution,
} from "./types";
import { createEmptyStepResult, extractOutputFromReply } from "./types";

/** 步骤执行器配置 */
export interface StepExecutorConfig {
  /** 默认超时时间（毫秒），默认 120000 (2分钟) */
  defaultTimeoutMs?: number;
  /** 最大重试次数，默认 3 */
  maxRetries?: number;
}

export class StepExecutor {
  private config: Required<StepExecutorConfig>;

  constructor(config?: StepExecutorConfig) {
    this.config = {
      defaultTimeoutMs: config?.defaultTimeoutMs ?? 120000,
      maxRetries: config?.maxRetries ?? 3,
    };
  }

  /** 执行单个工作流步骤 */
  async execute(
    step: WorkflowStep,
    execution: WorkflowExecution,
    context?: Record<string, string>
  ): Promise<StepResult> {
    const result = createEmptyStepResult(step.id);
    result.status = "running";
    result.startedAt = new Date().toISOString();

    try {
      const resolvedInput = this.resolveInputTemplate(
        step.inputTemplate,
        execution.stepResults,
        context
      );

      const agentId = await this.findMatchingAgent(step.agentRequirement);
      if (!agentId) {
        result.status = "failed";
        result.error = `未找到匹配的 Agent（需要能力: ${step.agentRequirement.capabilities.join(", ")}）`;
        result.completedAt = new Date().toISOString();
        return result;
      }

      result.agentId = agentId;

      const message = this.buildAgentMessage(
        agentId,
        resolvedInput,
        execution.taskId
      );

      const timeoutMs = (step.timeout || 120) * 1000;
      const reply = await this.executeWithTimeout(agentId, message, timeoutMs);

      result.output = extractOutputFromReply(reply);
      result.status = "completed";
      result.completedAt = new Date().toISOString();
      result.durationMs = result.completedAt
        ? new Date(result.completedAt).getTime() - new Date(result.startedAt).getTime()
        : 0;
    } catch (error) {
      result.status = "failed";
      result.error = error instanceof Error ? error.message : String(error);
      result.completedAt = new Date().toISOString();
      result.durationMs = result.completedAt
        ? new Date(result.completedAt).getTime() - new Date(result.startedAt).getTime()
        : 0;
    }

    return result;
  }

  /** 解析输入模板中的变量引用 */
  resolveInputTemplate(
    template: string,
    stepResults: Record<string, StepResult>,
    context?: Record<string, string>
  ): string {
    let resolved = template;

    const stepVarRegex = /\{\{step_([a-zA-Z0-9_]+)\.output\}\}/g;
    resolved = resolved.replace(stepVarRegex, (_match, stepId) => {
      const stepResult = stepResults[`step_${stepId}`] || stepResults[stepId];
      return stepResult?.output || `[步骤 step_${stepId} 的输出尚未就绪]`;
    });

    const taskDescRegex = /\{\{task_description\}\}/g;
    resolved = resolved.replace(taskDescRegex, context?.task_description || "[任务描述未提供]");

    if (context) {
      const contextVarRegex = /\{\{(\w+)\}\}/g;
      resolved = resolved.replace(contextVarRegex, (_match, key) => {
        return context[key] ?? `[变量 ${key} 未定义]`;
      });
    }

    return resolved;
  }

  /** 查找匹配步骤需求的 Agent */
  async findMatchingAgent(requirement: StepAgentRequirement): Promise<string | null> {
    if (requirement.agentId) {
      const adapter = agentRegistry.getAdapter(requirement.agentId);
      return adapter && adapter.status !== "offline" ? requirement.agentId : null;
    }

    const allAdapters = requirement.agentType && requirement.agentType !== "any"
      ? agentRegistry.getAdaptersByType(requirement.agentType)
      : agentRegistry.getAllAdapters();

    const onlineAdapters = allAdapters.filter((a) => a.status !== "offline");
    if (onlineAdapters.length === 0) return null;

    for (const adapter of onlineAdapters) {
      try {
        const capabilities = await adapter.getCapabilities();
        const capNames = capabilities.map((c) => c.name.toLowerCase());

        const hasAllCapabilities = requirement.capabilities.every((req) =>
          capNames.includes(req.toLowerCase())
        );

        if (hasAllCapabilities) {
          return adapter.agentId;
        }
      } catch {
        continue;
      }
    }

    return null;
  }

  /** 构建发送给 Agent 的消息 */
  private buildAgentMessage(
    agentId: string,
    content: string,
    taskId?: string | null
  ): AgentMessage {
    return {
      id: crypto.randomUUID(),
      groupId: `workflow_${taskId || "standalone"}`,
      senderId: "system",
      senderName: "工作流引擎",
      content,
      messageType: "text",
      metadata: { source: "workflow", taskId: taskId || undefined },
      timestamp: new Date().toISOString(),
    };
  }

  /** 带超时的 Agent 消息发送 */
  private async executeWithTimeout(
    agentId: string,
    message: AgentMessage,
    timeoutMs: number
  ): Promise<AgentReply> {
    const adapter = agentRegistry.getAdapter(agentId);
    if (!adapter) {
      throw new Error(`Agent ${agentId} 未注册`);
    }

    return new Promise<AgentReply>((resolve, reject) => {
      const timer = setTimeout(() => {
        reject(new Error(`Agent ${agentId} 响应超时（${timeoutMs / 1000}秒）`));
      }, timeoutMs);

      adapter
        .sendMessage(message)
        .then((reply) => {
          clearTimeout(timer);
          resolve(reply);
        })
        .catch((error) => {
          clearTimeout(timer);
          reject(error instanceof Error ? error : new Error(String(error)));
        });
    });
  }

  /** 验证步骤结果格式 */
  validateStepResult(result: StepResult): boolean {
    if (!result.stepId) return false;
    if (!["pending", "running", "completed", "failed", "skipped"].includes(result.status)) {
      return false;
    }
    if (result.status === "completed" && !result.output) return false;
    if (result.status === "failed" && !result.error) return false;
    return true;
  }
}

/** 全局单例步骤执行器 */
export const stepExecutor = new StepExecutor();
