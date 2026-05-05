import { NextRequest, NextResponse } from "next/server";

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
      error: NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "缺少 API Key（X-Hub-API-Key 请求头）" } },
        { status: 401 }
      ),
    };
  }

  const keyMap = parseApiKeys();
  const permission = keyMap.get(apiKey);

  if (!permission) {
    return {
      authenticated: false,
      permission: "readonly",
      error: NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "API Key 无效" } },
        { status: 401 }
      ),
    };
  }

  if (requiredPermission === "admin" && permission !== "admin") {
    return {
      authenticated: false,
      permission,
      error: NextResponse.json(
        { error: { code: "FORBIDDEN", message: "需要管理员权限的 API Key" } },
        { status: 403 }
      ),
    };
  }

  return { authenticated: true, permission };
}

export function apiError(code: string, message: string, status: number): NextResponse {
  return NextResponse.json({ error: { code, message } }, { status });
}
