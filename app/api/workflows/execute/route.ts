// ============================================================
// 工作流执行 API —— 创建并启动工作流执行
// POST: 创建执行实例 + 启动 + 执行第一步
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { workflowEngine } from "@/lib/workflow/engine";
import { stepExecutor } from "@/lib/workflow/executor";
import { recoveryManager } from "@/lib/workflow/recovery";
import type { CreateExecutionRequest, ExecutionResponse } from "@/lib/workflow/types";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const rl = await enforceRateLimit(request, "workflow", user.id);
  if (rl) return rl;

  let body: CreateExecutionRequest;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const { workflowId, taskId, context } = body;
  if (!workflowId) {
    return NextResponse.json({ error: "缺少 workflowId" }, { status: 400 });
  }

  const { data: workflowDef } = await supabase
    .from("workflows")
    .select("created_by, is_template")
    .eq("id", workflowId)
    .single();
  if (!workflowDef) {
    return NextResponse.json({ error: "工作流不存在" }, { status: 404 });
  }
  if (!(workflowDef as Record<string, unknown>).is_template && (workflowDef as unknown as { created_by: string }).created_by !== user.id) {
    return NextResponse.json({ error: "无权执行此工作流" }, { status: 403 });
  }

  try {
    const execution = await workflowEngine.createExecution(workflowId, taskId);
    const started = await workflowEngine.startExecution(execution.id);

    if (started.currentStep) {
      const workflow = await workflowEngine.getWorkflowDefinition(workflowId);
      const currentStepDef = workflow.steps.find((s) => s.id === started.currentStep);

      if (currentStepDef) {
        const stepResult = await stepExecutor.execute(currentStepDef, started, context);

        if (stepResult.status === "failed" && currentStepDef.onFailure) {
          const recoveryAction = await recoveryManager.handleError({
            step: currentStepDef,
            failedResult: stepResult,
            retryCount: 0,
            executionId: started.id,
            workflowId: started.workflowId,
            taskId: started.taskId,
            stepResults: started.stepResults,
            failedAgentIds: stepResult.agentId ? [stepResult.agentId] : [],
          });

          if (recoveryAction.shouldContinue && recoveryAction.result) {
            await workflowEngine.handleStepResult(started.id, currentStepDef.id, recoveryAction.result);
          } else if (!recoveryAction.shouldContinue) {
            await workflowEngine.failExecution(started.id, {
              stepId: currentStepDef.id,
              type: "agent_error",
              message: recoveryAction.message,
            });
          }
        } else {
          await workflowEngine.handleStepResult(started.id, currentStepDef.id, stepResult);
        }
      }
    }

    const finalExecution = await workflowEngine.getExecution(execution.id);
    const response: ExecutionResponse = {
      executionId: execution.id,
      status: finalExecution?.status ?? started.status,
      message: "工作流执行已创建并启动",
    };

    return NextResponse.json(response);
  } catch {
    return NextResponse.json(
      { error: "工作流执行失败" },
      { status: 500 }
    );
  }
}
