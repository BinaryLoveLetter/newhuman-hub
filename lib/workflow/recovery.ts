// ============================================================
// Phase 2: 工作流错误恢复机制
// 负责：错误分类、重试控制、跳过逻辑、备用 Agent 切换
// 策略：retry / skip / abort / fallback
// ============================================================

import { agentRegistry } from "@/lib/connector/registry";
import type {
  WorkflowStep,
  StepResult,
  WorkflowError,
  OnFailureStrategy,
  StepAgentRequirement,
  WorkflowExecution,
} from "./types";
import { stepExecutor } from "./executor";

/** 恢复动作结果 */
export interface RecoveryAction {
  /** 恢复策略 */
  strategy: OnFailureStrategy;
  /** 是否应该继续执行 */
  shouldContinue: boolean;
  /** 恢复后的步骤结果（如果重新执行） */
  result?: StepResult;
  /** 恢复说明 */
  message: string;
}

/** 恢复上下文，包含执行历史信息 */
export interface RecoveryContext {
  /** 当前步骤 */
  step: WorkflowStep;
  /** 失败的步骤结果 */
  failedResult: StepResult;
  /** 已重试次数 */
  retryCount: number;
  /** 工作流执行 ID */
  executionId: string;
  /** 工作流 ID */
  workflowId: string;
  /** 任务 ID */
  taskId: string | null;
  /** 步骤结果历史 */
  stepResults: Record<string, StepResult>;
  /** 已失败的 Agent ID（用于排除） */
  failedAgentIds?: string[];
}

export class RecoveryManager {
  /** 处理步骤失败，根据策略决定恢复动作 */
  async handleError(context: RecoveryContext): Promise<RecoveryAction> {
    const { step } = context;
    const strategy = step.onFailure || "abort";

    switch (strategy) {
      case "retry":
        return this.handleRetry(context);
      case "skip":
        return this.handleSkip(context);
      case "abort":
        return this.handleAbort(context);
      case "fallback":
        return this.handleFallback(context);
      default:
        return this.handleAbort(context);
    }
  }

  /** 重试策略：循环重试，避免递归栈溢出 */
  private async handleRetry(context: RecoveryContext): Promise<RecoveryAction> {
    const { step, executionId, workflowId, taskId, stepResults } = context;
    const maxRetries = step.retryCount ?? 2;
    let currentRetryCount = context.retryCount;

    while (currentRetryCount < maxRetries) {
      currentRetryCount++;

      try {
        const retryResult = await stepExecutor.execute(step, {
          id: executionId,
          workflowId,
          taskId,
          status: "running",
          currentStep: step.id,
          stepResults,
          error: null,
          startedAt: new Date().toISOString(),
          completedAt: null,
        });

        retryResult.retryCount = currentRetryCount;

        if (retryResult.status === "completed") {
          return {
            strategy: "retry",
            shouldContinue: true,
            result: retryResult,
            message: `步骤 "${step.name}" 重试成功（第 ${currentRetryCount} 次重试）`,
          };
        }

        if (retryResult.status === "failed" && step.onFailure !== "retry") {
          return {
            strategy: "retry",
            shouldContinue: false,
            message: `步骤 "${step.name}" 重试失败（第 ${currentRetryCount} 次重试）: ${retryResult.error}`,
          };
        }
      } catch (error) {
        return {
          strategy: "retry",
          shouldContinue: currentRetryCount < maxRetries,
          message: `步骤 "${step.name}" 重试异常（第 ${currentRetryCount} 次重试）: ${error instanceof Error ? error.message : String(error)}`,
        };
      }
    }

    return {
      strategy: "retry",
      shouldContinue: false,
      message: `步骤 "${step.name}" 已达最大重试次数 (${maxRetries})，放弃重试`,
    };
  }

  /** 跳过策略：记录跳过，继续下一步 */
  private handleSkip(context: RecoveryContext): RecoveryAction {
    const { step, failedResult } = context;

    const skippedResult: StepResult = {
      ...failedResult,
      status: "skipped",
      error: `步骤 "${step.name}" 被跳过: ${failedResult.error || "未知错误"}`,
      completedAt: new Date().toISOString(),
    };

    return {
      strategy: "skip",
      shouldContinue: true,
      result: skippedResult,
      message: `步骤 "${step.name}" 已跳过，继续执行后续步骤`,
    };
  }

  /** 终止策略：标记工作流失败 */
  private handleAbort(context: RecoveryContext): RecoveryAction {
    const { step, failedResult } = context;

    return {
      strategy: "abort",
      shouldContinue: false,
      message: `步骤 "${step.name}" 失败导致工作流终止: ${failedResult.error || "未知错误"}`,
    };
  }

  /** 备用策略：查找备用 Agent 重新执行 */
  private async handleFallback(context: RecoveryContext): Promise<RecoveryAction> {
    const { step, executionId, workflowId, taskId, stepResults, failedAgentIds } = context;

    const fallbackRequirement = step.fallbackRequirement || {
      capabilities: step.agentRequirement.capabilities,
      agentType: "any" as const,
    };

    const excludeIds = [...(failedAgentIds || [])];
    if (step.agentRequirement.agentId) {
      excludeIds.push(step.agentRequirement.agentId);
    }

    const fallbackAgentId = await this.findFallbackAgent(fallbackRequirement, excludeIds);

    if (!fallbackAgentId) {
      return {
        strategy: "fallback",
        shouldContinue: false,
        message: `步骤 "${step.name}" 无可用备用 Agent，工作流终止`,
      };
    }

    try {
      const fallbackStep: WorkflowStep = {
        ...step,
        agentRequirement: {
          ...step.agentRequirement,
          agentId: fallbackAgentId,
        },
      };

      const fallbackResult = await stepExecutor.execute(fallbackStep, {
        id: executionId,
        workflowId,
        taskId,
        status: "running",
        currentStep: step.id,
        stepResults,
        error: null,
        startedAt: new Date().toISOString(),
        completedAt: null,
      });

      if (fallbackResult.status === "completed") {
        return {
          strategy: "fallback",
          shouldContinue: true,
          result: fallbackResult,
          message: `步骤 "${step.name}" 使用备用 Agent ${fallbackAgentId} 执行成功`,
        };
      }

      return {
        strategy: "fallback",
        shouldContinue: false,
        message: `步骤 "${step.name}" 备用 Agent ${fallbackAgentId} 执行也失败: ${fallbackResult.error}`,
      };
    } catch (error) {
      return {
        strategy: "fallback",
        shouldContinue: false,
        message: `步骤 "${step.name}" 备用 Agent 执行异常: ${error instanceof Error ? error.message : String(error)}`,
      };
    }
  }

  /** 查找备用 Agent（排除已失败的 Agent） */
  private async findFallbackAgent(
    requirement: StepAgentRequirement,
    excludeIds: string[] = []
  ): Promise<string | null> {
    const allAdapters = agentRegistry.getAllAdapters();
    const onlineAdapters = allAdapters.filter(
      (a) => a.status !== "offline" && !excludeIds.includes(a.agentId)
    );

    if (requirement.agentId && !excludeIds.includes(requirement.agentId)) {
      const adapter = agentRegistry.getAdapter(requirement.agentId);
      return adapter && adapter.status !== "offline" ? requirement.agentId : null;
    }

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

  /** 创建错误记录 */
  createErrorRecord(
    stepId: string,
    error: unknown
  ): WorkflowError {
    if (error instanceof Error) {
      if (error.message.includes("超时")) {
        return { stepId, type: "timeout", message: error.message };
      }
      if (error.message.includes("未找到匹配")) {
        return { stepId, type: "no_matching_agent", message: error.message };
      }
      return { stepId, type: "agent_error", message: error.message };
    }

    return { stepId, type: "internal", message: String(error) };
  }

  /** 判断错误是否可重试 */
  isRetryable(error: WorkflowError): boolean {
    return error.type === "timeout" || error.type === "agent_error";
  }
}

/** 全局单例恢复管理器 */
export const recoveryManager = new RecoveryManager();
