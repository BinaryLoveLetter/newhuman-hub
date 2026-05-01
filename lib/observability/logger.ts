// ============================================================
// Agent 日志记录器 —— 记录每次消息收发的详细日志
// 支持：链路追踪、耗时统计、错误记录、批量写入
// ============================================================

import { createClient } from "@/lib/supabase/server";
import type { TablesInsert } from "@/lib/supabase/database.types";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "./app-logger";

const log = createLogger("AgentLogger");

/** 日志方向 */
type LogDirection = "inbound" | "outbound";

/** 日志状态 */
type LogStatus = "success" | "error" | "timeout";

/** 日志写入参数 */
interface AgentLogParams {
  agentId: string;
  groupId?: string;
  taskId?: string;
  traceId?: string;
  direction: LogDirection;
  contentPreview?: string;
  tokenCount?: number;
  latencyMs?: number;
  model?: string;
  status?: LogStatus;
  errorMessage?: string;
}

/** 链路追踪上下文 */
interface TraceContext {
  traceId: string;
  startTime: number;
}

export class AgentLogger {
  /**
   * 记录一条 Agent 调用日志
   */
  static async log(params: AgentLogParams): Promise<void> {
    try {
      const supabase = await createClient();

      const { error } = await supabase.from("agent_logs").insert(insertData("agent_logs", {
        agent_id: params.agentId,
        group_id: params.groupId ?? null,
        task_id: params.taskId ?? null,
        trace_id: params.traceId ?? null,
        direction: params.direction,
        content_preview: params.contentPreview
          ? params.contentPreview.slice(0, 200)
          : null,
        token_count: params.tokenCount ?? 0,
        latency_ms: params.latencyMs ?? 0,
        model: params.model ?? null,
        status: params.status ?? "success",
        error_message: params.errorMessage ?? null,
      }));

      if (error) {
        log.error("写入 agent_logs 失败", error);
      }
    } catch (err) {
      log.error("AgentLogger 异常", err);
    }
  }

  /**
   * 创建 Trace ID
   */
  static createTraceId(): string {
    return crypto.randomUUID();
  }

  /**
   * 开始链路追踪（返回追踪上下文）
   */
  static startTrace(): TraceContext {
    return {
      traceId: AgentLogger.createTraceId(),
      startTime: Date.now(),
    };
  }

  /**
   * 结束链路追踪并写入日志
   */
  static async endTrace(
    trace: TraceContext,
    params: {
      agentId: string;
      groupId?: string;
      taskId?: string;
      direction?: LogDirection;
      contentPreview?: string;
      tokenCount?: number;
      model?: string;
      status?: LogStatus;
      errorMessage?: string;
    }
  ): Promise<void> {
    const latencyMs = Date.now() - trace.startTime;

    await AgentLogger.log({
      agentId: params.agentId,
      groupId: params.groupId,
      taskId: params.taskId,
      traceId: trace.traceId,
      direction: params.direction ?? "outbound",
      contentPreview: params.contentPreview,
      tokenCount: params.tokenCount,
      latencyMs,
      model: params.model,
      status: params.status ?? "success",
      errorMessage: params.errorMessage,
    });
  }

  /**
   * 记录 inbound 消息（用户发给 Agent）
   */
  static async logInbound(params: {
    agentId: string;
    groupId?: string;
    taskId?: string;
    traceId?: string;
    contentPreview?: string;
    model?: string;
  }): Promise<void> {
    await AgentLogger.log({
      agentId: params.agentId,
      groupId: params.groupId,
      taskId: params.taskId,
      traceId: params.traceId,
      direction: "inbound",
      contentPreview: params.contentPreview,
      model: params.model,
      status: "success",
      latencyMs: 0,
    });
  }

  /**
   * 记录错误
   */
  static async logError(params: {
    agentId: string;
    groupId?: string;
    taskId?: string;
    traceId?: string;
    errorMessage: string;
    latencyMs?: number;
  }): Promise<void> {
    await AgentLogger.log({
      agentId: params.agentId,
      groupId: params.groupId,
      taskId: params.taskId,
      traceId: params.traceId,
      direction: "outbound",
      status: "error",
      errorMessage: params.errorMessage,
      latencyMs: params.latencyMs ?? 0,
    });
  }
}
