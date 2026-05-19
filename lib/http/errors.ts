import { NextResponse } from "next/server";

/**
 * Canonical error response shape used by every API route.
 *
 * Shape: { error: string; code: string; details?: unknown }
 *
 * - `error` is the human-readable Chinese message — what the UI shows
 *   directly. Existing frontend code reads `data.error` as a string, so this
 *   field is the back-compat contract.
 * - `code` is a stable machine-readable identifier (UPPER_SNAKE) the frontend
 *   can branch on without parsing localized text.
 * - `details` is optional structured context (Zod flatten output, validation
 *   field map, etc.) for debugging.
 *
 * Two legacy shapes existed across the codebase before this helper:
 *   1) `{ error: "..." }` — the dominant style, kept as the readable field.
 *   2) `{ error: { code, message } }` — used by api-key-auth and a few agent
 *      routes. We migrate those to the flat shape below; the nested form is
 *      retired.
 */

export type ApiErrorCode =
  | "VALIDATION_ERROR"
  | "UNAUTHORIZED"
  | "FORBIDDEN"
  | "NOT_FOUND"
  | "CONFLICT"
  | "RATE_LIMITED"
  | "INTERNAL_ERROR"
  | "BAD_REQUEST"
  | "UNAVAILABLE";

export interface ApiErrorBody {
  error: string;
  code: ApiErrorCode | string;
  details?: unknown;
}

export function errorResponse(
  message: string,
  status: number,
  code: ApiErrorCode | string,
  details?: unknown,
): NextResponse<ApiErrorBody> {
  const body: ApiErrorBody = { error: message, code };
  if (details !== undefined) body.details = details;
  return NextResponse.json(body, { status });
}

// ─── Common shortcuts ───────────────────────────────────────────────────────

export const unauthorized = (message = "未授权") =>
  errorResponse(message, 401, "UNAUTHORIZED");

export const forbidden = (message = "无权操作") =>
  errorResponse(message, 403, "FORBIDDEN");

export const notFound = (message = "资源不存在") =>
  errorResponse(message, 404, "NOT_FOUND");

export const badRequest = (message = "请求无效", details?: unknown) =>
  errorResponse(message, 400, "BAD_REQUEST", details);

export const validationError = (message = "参数验证失败", details?: unknown) =>
  errorResponse(message, 400, "VALIDATION_ERROR", details);

export const conflict = (message = "资源冲突") =>
  errorResponse(message, 409, "CONFLICT");

export const internalError = (message = "服务器内部错误") =>
  errorResponse(message, 500, "INTERNAL_ERROR");

export const unavailable = (message = "服务暂不可用") =>
  errorResponse(message, 503, "UNAVAILABLE");
