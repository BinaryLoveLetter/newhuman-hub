import { NextResponse, type NextRequest } from "next/server";
import type { ApiErrorBody } from "./errors";
import { reportApiError } from "@/lib/observability/error-reporter";

/**
 * Centralized 500-path handler for API routes.
 *
 * Usage:
 *   } catch (err) {
 *     return handleApiError(err, request, { userId });
 *   }
 *
 * Responsibilities:
 *  1. Pick up (or generate) a trace id so the failure is correlateable across
 *     middleware/Sentry/log. The middleware sets `x-request-id` on every
 *     `/api/*` request; we honor that and fall back to a random UUID for
 *     code-paths that miss it.
 *  2. Forward to `reportApiError` — which already handles Sentry capture +
 *     structured log via the AppLogger.
 *  3. Return the unified 500 body. The trace id is exposed:
 *       - in the JSON: `details.traceId`
 *       - in a response header: `X-Trace-Id`
 *     so the frontend can surface it (e.g. "请联系客服并附上 ID: …") and
 *     support can grep logs/Sentry by it.
 *
 * The handler intentionally never re-throws — every catch site that calls
 * it gets a NextResponse back, ready to return.
 */
export function handleApiError(
  err: unknown,
  request?: Request | NextRequest,
  extraContext?: Record<string, unknown>,
  userMessage = "服务器内部错误",
): NextResponse<ApiErrorBody> {
  const traceId =
    request?.headers.get("x-request-id") ??
    request?.headers.get("x-trace-id") ??
    crypto.randomUUID();

  let path: string | undefined;
  if (request) {
    try {
      path = new URL(request.url).pathname;
    } catch {
      // ignore — best-effort context only
    }
  }

  reportApiError(err, {
    traceId,
    method: request?.method,
    path,
    ...extraContext,
  });

  const body: ApiErrorBody = {
    error: userMessage,
    code: "INTERNAL_ERROR",
    details: { traceId },
  };
  return NextResponse.json(body, {
    status: 500,
    headers: { "X-Trace-Id": traceId },
  });
}
