// ============================================================
// 工作流执行详情 API —— 查询/暂停/恢复/取消
// GET: 查询执行状态
// POST: 暂停/恢复/取消执行
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { workflowEngine } from "@/lib/workflow/engine";
import { stepExecutor } from "@/lib/workflow/executor";
import { recoveryManager } from "@/lib/workflow/recovery";

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  try {
    const execution = await workflowEngine.getExecution(id);
    if (!execution) {
      return NextResponse.json({ error: "执行实例不存在" }, { status: 404 });
    }

    const { data: workflowDef } = await supabase
      .from("workflows")
      .select("created_by")
      .eq("id", execution.workflowId)
      .single();
    if (workflowDef && (workflowDef as unknown as { created_by: string }).created_by !== user.id) {
      return NextResponse.json({ error: "无权查看此工作流执行" }, { status: 403 });
    }

    return NextResponse.json(execution);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "查询失败" },
      { status: 500 }
    );
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: { action?: string; context?: Record<string, string> };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const { action, context } = body;

  const { data: executionCheck } = await supabase
    .from("workflow_executions")
    .select("workflow_id, workflows(created_by)")
    .eq("id", id)
    .single();
  if (executionCheck) {
    const wfOwner = ((executionCheck as Record<string, unknown>).workflows as { created_by: string } | null)?.created_by;
    if (wfOwner && wfOwner !== user.id) {
      return NextResponse.json({ error: "无权操作此工作流执行" }, { status: 403 });
    }
  }

  try {
    switch (action) {
      case "pause": {
        await workflowEngine.pauseExecution(id);
        return NextResponse.json({ message: "工作流已暂停", executionId: id });
      }

      case "resume": {
        await workflowEngine.resumeExecution(id);
        const execution = await workflowEngine.getExecution(id);

        if (execution?.currentStep) {
          const workflow = await workflowEngine.getWorkflowDefinition(execution.workflowId);
          const currentStepDef = workflow.steps.find((s) => s.id === execution.currentStep);

          if (currentStepDef) {
            const stepResult = await stepExecutor.execute(currentStepDef, execution, context);
            await workflowEngine.handleStepResult(id, currentStepDef.id, stepResult);
          }
        }

        const updated = await workflowEngine.getExecution(id);
        return NextResponse.json(updated ?? { message: "工作流已恢复", executionId: id });
      }

      case "cancel": {
        await workflowEngine.cancelExecution(id);
        return NextResponse.json({ message: "工作流已取消", executionId: id });
      }

      case "advance": {
        const execution = await workflowEngine.getExecution(id);
        if (!execution || execution.status !== "running") {
          return NextResponse.json({ error: "工作流不在运行状态" }, { status: 400 });
        }

        if (!execution.currentStep) {
          return NextResponse.json({ error: "没有当前步骤可执行" }, { status: 400 });
        }

        const workflow = await workflowEngine.getWorkflowDefinition(execution.workflowId);
        const currentStepDef = workflow.steps.find((s) => s.id === execution.currentStep);

        if (!currentStepDef) {
          return NextResponse.json({ error: "步骤定义不存在" }, { status: 404 });
        }

        const stepResult = await stepExecutor.execute(currentStepDef, execution, context);

        if (stepResult.status === "failed" && currentStepDef.onFailure) {
          const recoveryAction = await recoveryManager.handleError({
            step: currentStepDef,
            failedResult: stepResult,
            retryCount: stepResult.retryCount,
            executionId: id,
            workflowId: execution.workflowId,
            taskId: execution.taskId,
            stepResults: execution.stepResults,
            failedAgentIds: stepResult.agentId ? [stepResult.agentId] : [],
          });

          if (recoveryAction.shouldContinue && recoveryAction.result) {
            await workflowEngine.handleStepResult(id, currentStepDef.id, recoveryAction.result);
          } else if (!recoveryAction.shouldContinue) {
            await workflowEngine.failExecution(id, {
              stepId: currentStepDef.id,
              type: "agent_error",
              message: recoveryAction.message,
            });
          }
        } else {
          await workflowEngine.handleStepResult(id, currentStepDef.id, stepResult);
        }

        const updated = await workflowEngine.getExecution(id);
        return NextResponse.json(updated);
      }

      default:
        return NextResponse.json({ error: "未知操作" }, { status: 400 });
    }
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "操作失败" },
      { status: 500 }
    );
  }
}
