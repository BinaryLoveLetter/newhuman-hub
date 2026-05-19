import { NextRequest, NextResponse } from "next/server";
import { errorResponse, unauthorized, forbidden } from "@/lib/http/errors";

export type ApiKeyPermission = "readonly" | "admin";

export interface ApiKeyAuthResult {
  authenticated: boolean;
  permission: ApiKeyPermission;
  error?: NextResponse;
}

const VALID_PERMISSIONS: ApiKeyPermission[] = ["readonly", "admin"];

function parseApiKeys(): Map<string, ApiKeyPermission> {
  const keysStr = process.env.HUB_API_KEYS || "";
  const keyMap = new Map<string, ApiKeyPermission>();

  if (!keysStr) return keyMap;

  for (const entry of keysStr.split(",")) {
    const trimmed = entry.trim();
    if (!trimmed) continue;

    const colonIdx = trimmed.indexOf(":");
    if (colonIdx === -1) continue;

    const prefix = trimmed.substring(0, colonIdx);
    const key = trimmed.substring(colonIdx + 1);

    if (VALID_PERMISSIONS.includes(prefix as ApiKeyPermission) && key) {
      keyMap.set(key, prefix as ApiKeyPermission);
    }
  }

  return keyMap;
}

export function authenticateApiKey(
  request: NextRequest,
  requiredPermission: ApiKeyPermission = "readonly"
): ApiKeyAuthResult {
  const apiKey = request.headers.get("x-hub-api-key");

  if (!apiKey) {
    return {
      authenticated: false,
      permission: "readonly",
      error: unauthorized("缺少 API Key（X-Hub-API-Key 请求头）"),
    };
  }

  const keyMap = parseApiKeys();
  const permission = keyMap.get(apiKey);

  if (!permission) {
    return {
      authenticated: false,
      permission: "readonly",
      error: unauthorized("API Key 无效"),
    };
  }

  if (requiredPermission === "admin" && permission !== "admin") {
    return {
      authenticated: false,
      permission,
      error: forbidden("需要管理员权限的 API Key"),
    };
  }

  return { authenticated: true, permission };
}

/**
 * @deprecated Use `errorResponse(message, status, code)` from `lib/http/errors`
 * directly, or the named shortcuts. Retained for back-compat — produces the
 * unified flat shape now.
 */
export function apiError(code: string, message: string, status: number): NextResponse {
  return errorResponse(message, status, code);
}
