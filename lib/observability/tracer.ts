// ============================================================
// 链路追踪模块 —— 全链路 Trace ID 贯穿，记录请求生命周期
// 支持：Span 创建/结束、上下文传播、与 AgentLogger 集成
// ============================================================

import { AgentLogger } from "./logger";
import { createLogger } from "./app-logger";

const log = createLogger("Tracer");

export interface SpanData {
  [key: string]: string | number | boolean | null;
}

export interface Span {
  traceId: string;
  spanId: string;
  parentSpanId: string | null;
  operation: string;
  startTime: number;
  endTime: number | null;
  status: "ok" | "error";
  data: SpanData;
}

export interface TraceResult {
  traceId: string;
  spans: Span[];
  totalDurationMs: number;
  status: "ok" | "error";
}

class TraceContext {
  private spans: Span[] = [];
  private currentSpanId: string | null = null;

  constructor(public readonly traceId: string) {}

  startSpan(operation: string, data: SpanData = {}): string {
    const spanId = crypto.randomUUID();
    const span: Span = {
      traceId: this.traceId,
      spanId,
      parentSpanId: this.currentSpanId,
      operation,
      startTime: Date.now(),
      endTime: null,
      status: "ok",
      data,
    };
    this.spans.push(span);
    this.currentSpanId = spanId;
    return spanId;
  }

  endSpan(spanId: string, status: "ok" | "error" = "ok", data: SpanData = {}): void {
    const span = this.spans.find((s) => s.spanId === spanId);
    if (!span) {
      log.warn("结束不存在的 Span", { spanId, traceId: this.traceId });
      return;
    }
    span.endTime = Date.now();
    span.status = status;
    Object.assign(span.data, data);

    if (this.currentSpanId === spanId) {
      this.currentSpanId = span.parentSpanId;
    }
  }

  getCurrentSpanId(): string | null {
    return this.currentSpanId;
  }

  getResult(): TraceResult {
    const hasError = this.spans.some((s) => s.status === "error");
    const firstSpan = this.spans[0];
    const lastEndedSpan = [...this.spans]
      .filter((s) => s.endTime !== null)
      .sort((a, b) => (b.endTime ?? 0) - (a.endTime ?? 0))[0];

    const totalDurationMs =
      firstSpan && lastEndedSpan
        ? (lastEndedSpan.endTime ?? Date.now()) - firstSpan.startTime
        : 0;

    return {
      traceId: this.traceId,
      spans: this.spans,
      totalDurationMs,
      status: hasError ? "error" : "ok",
    };
  }

  getSpanCount(): number {
    return this.spans.length;
  }
}

export class Tracer {
  private static activeTraces = new Map<string, TraceContext>();

  static startTrace(operation: string, data: SpanData = {}): {
    traceId: string;
    rootSpanId: string;
  } {
    const traceId = crypto.randomUUID();
    const context = new TraceContext(traceId);
    const rootSpanId = context.startSpan(operation, data);
    Tracer.activeTraces.set(traceId, context);

    return { traceId, rootSpanId };
  }

  static startSpan(traceId: string, operation: string, data: SpanData = {}): string | null {
    const context = Tracer.activeTraces.get(traceId);
    if (!context) {
      log.warn("找不到 Trace 上下文", { traceId });
      return null;
    }
    return context.startSpan(operation, data);
  }

  static endSpan(
    traceId: string,
    spanId: string,
    status: "ok" | "error" = "ok",
    data: SpanData = {}
  ): void {
    const context = Tracer.activeTraces.get(traceId);
    if (!context) return;
    context.endSpan(spanId, status, data);
  }

  static async endTrace(
    traceId: string,
    params?: {
      agentId?: string;
      groupId?: string;
      taskId?: string;
    }
  ): Promise<TraceResult | null> {
    const context = Tracer.activeTraces.get(traceId);
    if (!context) return null;

    const result = context.getResult();
    Tracer.activeTraces.delete(traceId);

    if (params?.agentId) {
      const rootSpan = result.spans[0];
      await AgentLogger.log({
        agentId: params.agentId,
        groupId: params.groupId,
        taskId: params.taskId,
        traceId,
        direction: "outbound",
        contentPreview: rootSpan?.operation ?? "trace",
        latencyMs: result.totalDurationMs,
        status: result.status === "ok" ? "success" : "error",
      });
    }

    return result;
  }

  static getTrace(traceId: string): TraceContext | undefined {
    return Tracer.activeTraces.get(traceId);
  }

  static getActiveTraceCount(): number {
    return Tracer.activeTraces.size;
  }

  static cleanupStaleTraces(maxAgeMs: number = 30 * 60 * 1000): number {
    const now = Date.now();
    let cleaned = 0;

    for (const [traceId, context] of Tracer.activeTraces) {
      const result = context.getResult();
      const firstSpan = result.spans[0];
      if (firstSpan && now - firstSpan.startTime > maxAgeMs) {
        Tracer.activeTraces.delete(traceId);
        cleaned++;
      }
    }

    return cleaned;
  }
}
