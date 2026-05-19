import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { workflowEngine } from "@/lib/workflow/engine";
import { stepExecutor } from "@/lib/workflow/executor";
import { recoveryManager } from "@/lib/workflow/recovery";
import type { CreateExecutionRequest, ExecutionResponse } from "@/lib/workflow/types";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

import { badRequest, forbidden, notFound, unauthorized, validationError } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
export async function POST(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "admin");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    let body: CreateExecutionRequest & { userId?: string };
    try { body = await request.json(); } catch { return validationError("请求体格式错误"); }

    const { workflowId, taskId, context } = body;
    if (!workflowId) return badRequest("缺少 workflowId");

    if (isApiKeyAuth) {
      supabase = createAdminClient();
    } else {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return unauthorized();
    }

    const { data: workflowDef } = await supabase
      .from("workflows")
      .select("created_by, is_template")
      .eq("id", workflowId)
      .single();

    if (!workflowDef) return notFound("工作流不存在");

    if (!isApiKeyAuth) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user && !(workflowDef as Record<string, unknown>).is_template && (workflowDef as unknown as { created_by: string }).created_by !== user.id) {
        return forbidden("无权执行此工作流");
      }
    }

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
  } catch (err) {
    return handleApiError(err, request, undefined, "工作流执行失败");
  }
}
