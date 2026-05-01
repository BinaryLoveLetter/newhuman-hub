// ============================================================
// Phase 2: 工作流引擎
// 负责：创建执行实例、步骤调度、状态管理、事件广播
// 工作流执行流程：创建 → 调度步骤 → 处理结果 → 推进/完成
// ============================================================

import { createClient as createServerClient } from "@/lib/supabase/server";
import { agentRegistry } from "@/lib/connector/registry";
import { recoveryManager } from "./recovery";
import type {
  WorkflowDefinition,
  WorkflowStep,
  WorkflowExecution,
  WorkflowExecutionStatus,
  StepResult,
  WorkflowEvent,
  WorkflowEventHandler,
  WorkflowError,
  WorkflowRow,
  WorkflowExecutionRow,
} from "./types";
import {
  workflowRowToDefinition,
  executionRowToExecution,
  createEmptyStepResult,
} from "./types";
import type { TablesInsert, TablesUpdate } from "@/lib/supabase/database.types";
import type { Json } from "@/lib/supabase/database.types";
import { insertData, updateData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("WorkflowEngine");

export class WorkflowEngine {
  private eventHandlers: WorkflowEventHandler[] = [];

  /** 订阅工作流事件 */
  onEvent(handler: WorkflowEventHandler): () => void {
    this.eventHandlers.push(handler);
    return () => {
      this.eventHandlers = this.eventHandlers.filter((h) => h !== handler);
    };
  }

  /** 广播工作流事件 */
  private emit(event: WorkflowEvent): void {
    for (const handler of this.eventHandlers) {
      try {
        handler(event);
      } catch {
        // 忽略事件处理器错误
      }
    }
  }

  /** 创建工作流执行实例 */
  async createExecution(
    workflowId: string,
    taskId?: string
  ): Promise<WorkflowExecution> {
    const supabase = await createServerClient();

    const { data: workflowData, error: wfError } = await supabase
      .from("workflows")
      .select("*")
      .eq("id", workflowId)
      .single();

    if (wfError || !workflowData) {
      throw new Error(`工作流不存在: ${workflowId}`);
    }

    const workflow = workflowRowToDefinition(workflowData as WorkflowRow);

    if (!workflow.steps || workflow.steps.length === 0) {
      throw new Error(`工作流 "${workflow.name}" 没有定义步骤`);
    }

    const initialStepResults: Record<string, StepResult> = {};
    for (const step of workflow.steps) {
      initialStepResults[step.id] = createEmptyStepResult(step.id);
    }

    const insertPayload: TablesInsert<"workflow_executions"> = {
      workflow_id: workflowId,
      task_id: taskId || null,
      status: "pending",
      current_step: null,
      step_results: initialStepResults as unknown as Json,
      error: null,
    };

    const { data: executionData, error: execError } = await supabase
      .from("workflow_executions")
      .insert(insertData("workflow_executions", insertPayload))
      .select()
      .single();

    if (execError || !executionData) {
      throw new Error(`创建工作流执行失败: ${execError?.message}`);
    }

    return executionRowToExecution(executionData as WorkflowExecutionRow);
  }

  /** 启动工作流执行 */
  async startExecution(executionId: string): Promise<WorkflowExecution> {
    const execution = await this.getExecution(executionId);
    if (!execution) {
      throw new Error(`执行实例不存在: ${executionId}`);
    }

    if (execution.status !== "pending") {
      throw new Error(`执行实例状态不是 pending，无法启动: ${execution.status}`);
    }

    await this.updateExecutionStatus(executionId, "running");

    this.emit({
      type: "execution_started",
      executionId,
      workflowId: execution.workflowId,
    });

    const workflow = await this.getWorkflowDefinition(execution.workflowId);
    const firstStep = this.getFirstStep(workflow);

    if (!firstStep) {
      await this.completeExecution(executionId);
    } else {
      await this.setCurrentStep(executionId, firstStep.id);
    }

    const result = await this.getExecution(executionId);
    if (!result) throw new Error(`执行实例丢失: ${executionId}`);
    return result;
  }

  /** 处理步骤执行结果，推进工作流 */
  async handleStepResult(
    executionId: string,
    stepId: string,
    result: StepResult
  ): Promise<WorkflowExecution> {
    const execution = await this.getExecution(executionId);
    if (!execution) {
      throw new Error(`执行实例不存在: ${executionId}`);
    }

    const updatedStepResults = { ...execution.stepResults, [stepId]: result };
    await this.updateStepResults(executionId, updatedStepResults);

    if (result.status === "completed") {
      this.emit({ type: "step_completed", executionId, stepId, result });

      const nextStep = await this.getNextStep(execution, stepId);
      if (nextStep) {
        await this.setCurrentStep(executionId, nextStep.id);
      } else {
        await this.completeExecution(executionId);
      }
    } else if (result.status === "failed") {
      this.emit({
        type: "step_failed",
        executionId,
        stepId,
        error: { stepId, type: "agent_error", message: result.error || "步骤执行失败" },
      });

      const workflow = await this.getWorkflowDefinition(execution.workflowId);
      const failedStep = workflow.steps.find((s) => s.id === stepId);

      if (failedStep?.onFailure) {
        const recoveryAction = await recoveryManager.handleError({
          step: failedStep,
          failedResult: result,
          retryCount: result.retryCount,
          executionId,
          workflowId: execution.workflowId,
          taskId: execution.taskId,
          stepResults: execution.stepResults,
          failedAgentIds: result.agentId ? [result.agentId] : [],
        });

        if (recoveryAction.shouldContinue && recoveryAction.result) {
          const recoveredResults = { ...execution.stepResults, [stepId]: recoveryAction.result };
          await this.updateStepResults(executionId, recoveredResults);

          const nextStep = await this.getNextStep(execution, stepId);
          if (nextStep) {
            await this.setCurrentStep(executionId, nextStep.id);
          } else {
            await this.completeExecution(executionId);
          }
        } else if (!recoveryAction.shouldContinue) {
          await this.failExecution(executionId, {
            stepId,
            type: "agent_error",
            message: recoveryAction.message,
          });
        }
      } else {
        await this.failExecution(executionId, {
          stepId,
          type: "agent_error",
          message: result.error || "步骤执行失败，无恢复策略",
        });
      }
    } else if (result.status === "skipped") {
      this.emit({
        type: "step_skipped",
        executionId,
        stepId,
        reason: result.error || "步骤被跳过",
      });

      const nextStep = await this.getNextStep(execution, stepId);
      if (nextStep) {
        await this.setCurrentStep(executionId, nextStep.id);
      } else {
        await this.completeExecution(executionId);
      }
    }

    const updated = await this.getExecution(executionId);
    if (!updated) throw new Error(`执行实例丢失: ${executionId}`);
    return updated;
  }

  /** 暂停工作流执行 */
  async pauseExecution(executionId: string): Promise<void> {
    const execution = await this.getExecution(executionId);
    if (!execution || execution.status !== "running") {
      throw new Error(`无法暂停：执行实例状态不是 running`);
    }

    await this.updateExecutionStatus(executionId, "paused");
    this.emit({ type: "execution_paused", executionId, workflowId: execution.workflowId });
  }

  /** 恢复工作流执行 */
  async resumeExecution(executionId: string): Promise<void> {
    const execution = await this.getExecution(executionId);
    if (!execution || execution.status !== "paused") {
      throw new Error(`无法恢复：执行实例状态不是 paused`);
    }

    await this.updateExecutionStatus(executionId, "running");
    this.emit({ type: "execution_resumed", executionId, workflowId: execution.workflowId });
  }

  /** 取消工作流执行 */
  async cancelExecution(executionId: string): Promise<void> {
    const execution = await this.getExecution(executionId);
    if (!execution) {
      throw new Error(`执行实例不存在: ${executionId}`);
    }

    await this.failExecution(executionId, {
      stepId: execution.currentStep || "",
      type: "internal",
      message: "工作流被手动取消",
    });
  }

  /** 标记执行失败 */
  async failExecution(executionId: string, error: WorkflowError): Promise<void> {
    const supabase = await createServerClient();
    const updatePayload: TablesUpdate<"workflow_executions"> = {
      status: "failed",
      error: error as unknown as Json,
      completed_at: new Date().toISOString(),
    };

    const { error: dbError } = await supabase
      .from("workflow_executions")
      .update(updateData("workflow_executions", updatePayload))
      .eq("id", executionId);

      if (dbError) {
      log.error(`标记执行失败时数据库更新失败: ${dbError.message}`);
    }

    const execution = await this.getExecution(executionId);
    this.emit({
      type: "execution_failed",
      executionId,
      workflowId: execution?.workflowId || "",
      error,
    });
  }

  /** 获取执行实例 */
  async getExecution(executionId: string): Promise<WorkflowExecution | null> {
    const supabase = await createServerClient();
    const { data, error } = await supabase
      .from("workflow_executions")
      .select("*")
      .eq("id", executionId)
      .single();

    if (error || !data) return null;
    return executionRowToExecution(data as WorkflowExecutionRow);
  }

  /** 获取工作流定义 */
  async getWorkflowDefinition(workflowId: string): Promise<WorkflowDefinition> {
    const supabase = await createServerClient();
    const { data, error } = await supabase
      .from("workflows")
      .select("*")
      .eq("id", workflowId)
      .single();

    if (error || !data) {
      throw new Error(`工作流不存在: ${workflowId}`);
    }

    return workflowRowToDefinition(data as WorkflowRow);
  }

  /** 获取公共工作流模板列表 */
  async getTemplates(category?: string): Promise<WorkflowDefinition[]> {
    const supabase = await createServerClient();
    let query = supabase
      .from("workflows")
      .select("*")
      .eq("is_template", true);

    if (category) {
      query = query.eq("category", category);
    }

    const { data, error } = await query;
    if (error || !data) return [];

    return (data as WorkflowRow[]).map(workflowRowToDefinition);
  }

  /** 获取任务的执行实例 */
  async getTaskExecution(taskId: string): Promise<WorkflowExecution | null> {
    const supabase = await createServerClient();
    const { data, error } = await supabase
      .from("workflow_executions")
      .select("*")
      .eq("task_id", taskId)
      .order("started_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error || !data) return null;
    return executionRowToExecution(data as WorkflowExecutionRow);
  }

  // ============================================================
  // 私有辅助方法
  // ============================================================

  /** 获取工作流的第一个步骤（入度为 0 的步骤） */
  private getFirstStep(workflow: WorkflowDefinition): WorkflowStep | null {
    if (!workflow.steps || workflow.steps.length === 0) return null;

    const targetStepIds = new Set(workflow.connections.map((c) => c.to));
    const entrySteps = workflow.steps.filter((s) => !targetStepIds.has(s.id));

    return entrySteps.length > 0 ? entrySteps[0] : workflow.steps[0];
  }

  /** 获取下一步骤 */
  private async getNextStep(
    execution: WorkflowExecution,
    currentStepId: string
  ): Promise<WorkflowStep | null> {
    const workflow = await this.getWorkflowDefinition(execution.workflowId);

    const outgoingConnections = workflow.connections.filter(
      (c) => c.from === currentStepId
    );

    if (outgoingConnections.length === 0) return null;

    const nextStepIds = outgoingConnections.map((c) => c.to);

    const pendingNextSteps = nextStepIds.filter((stepId) => {
      const result = execution.stepResults[stepId];
      return !result || result.status === "pending";
    });

    if (pendingNextSteps.length === 0) return null;

    const nextStep = workflow.steps.find((s) => s.id === pendingNextSteps[0]);
    return nextStep || null;
  }

  /** 更新执行状态 */
  private async updateExecutionStatus(
    executionId: string,
    status: WorkflowExecutionStatus
  ): Promise<void> {
    const supabase = await createServerClient();
    const { error } = await supabase
      .from("workflow_executions")
      .update(updateData("workflow_executions", { status }))
      .eq("id", executionId);

    if (error) {
      throw new Error(`更新执行状态失败: ${error.message}`);
    }
  }

  /** 设置当前步骤 */
  private async setCurrentStep(executionId: string, stepId: string): Promise<void> {
    const supabase = await createServerClient();
    const { error } = await supabase
      .from("workflow_executions")
      .update(updateData("workflow_executions", { current_step: stepId }))
      .eq("id", executionId);

    if (error) {
      throw new Error(`设置当前步骤失败: ${error.message}`);
    }
  }

  /** 更新步骤结果 */
  private async updateStepResults(
    executionId: string,
    stepResults: Record<string, StepResult>
  ): Promise<void> {
    const supabase = await createServerClient();
    const updatePayload: TablesUpdate<"workflow_executions"> = {
      step_results: stepResults as unknown as Json,
    };

    const { error } = await supabase
      .from("workflow_executions")
      .update(updateData("workflow_executions", updatePayload))
      .eq("id", executionId);

    if (error) {
      throw new Error(`更新步骤结果失败: ${error.message}`);
    }
  }

  /** 标记执行完成 */
  private async completeExecution(executionId: string): Promise<void> {
    const supabase = await createServerClient();
    const updatePayload: TablesUpdate<"workflow_executions"> = {
      status: "completed",
      completed_at: new Date().toISOString(),
      current_step: null,
    };

    const { error: dbError } = await supabase
      .from("workflow_executions")
      .update(updateData("workflow_executions", updatePayload))
      .eq("id", executionId);

    if (dbError) {
      log.error(`标记执行完成时数据库更新失败: ${dbError.message}`);
    }

    const execution = await this.getExecution(executionId);
    this.emit({
      type: "execution_completed",
      executionId,
      workflowId: execution?.workflowId || "",
    });
  }
}

/** 全局单例工作流引擎 */
export const workflowEngine = new WorkflowEngine();
