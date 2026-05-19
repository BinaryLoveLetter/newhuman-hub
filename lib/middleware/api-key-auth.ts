import { NextRequest, NextResponse } from "next/server";
import { errorResponse, unauthorized, forbidden } from "@/lib/http/errors";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("ApiKeyAuth");

export type ApiKeyPermission = "readonly" | "admin";

export interface ApiKeyAuthResult {
  authenticated: boolean;
  permission: ApiKeyPermission;
  error?: NextResponse;
}

const VALID_PERMISSIONS: ApiKeyPermission[] = ["readonly", "admin"];

// Cache the parsed HUB_API_KEYS map. process.env is frozen at runtime (Vercel,
// k8s, etc.), so reparsing on every request is wasteful — and previously
// O(N) scan + Map rebuild on every authenticateApiKey call.
let _cachedKeyMap: Map<string, ApiKeyPermission> | null = null;
let _cachedKeyMapSource: string | null = null;

function parseApiKeys(): Map<string, ApiKeyPermission> {
  const keysStr = process.env.HUB_API_KEYS || "";
  if (_cachedKeyMap && _cachedKeyMapSource === keysStr) return _cachedKeyMap;

  const keyMap = new Map<string, ApiKeyPermission>();
  let invalidCount = 0;

  if (keysStr) {
    for (const entry of keysStr.split(",")) {
      const trimmed = entry.trim();
      if (!trimmed) continue;

      const colonIdx = trimmed.indexOf(":");
      if (colonIdx === -1) {
        invalidCount++;
        continue;
      }

      const prefix = trimmed.substring(0, colonIdx);
      const key = trimmed.substring(colonIdx + 1);

      if (VALID_PERMISSIONS.includes(prefix as ApiKeyPermission) && key) {
        keyMap.set(key, prefix as ApiKeyPermission);
      } else {
        invalidCount++;
      }
    }
  }

  // One-time warning on parse so misconfigured envs are loud, but not on every
  // request. The cache key changes only when env changes (effectively never).
  if (_cachedKeyMapSource !== keysStr) {
    if (keysStr && keyMap.size === 0) {
      log.error(
        "HUB_API_KEYS is set but no valid entries parsed — admin/readonly API access via x-hub-api-key will fail. " +
        "Format: \"readonly:<key1>,admin:<key2>\"",
        { invalidCount, rawLength: keysStr.length },
      );
    } else if (invalidCount > 0) {
      log.warn(
        `HUB_API_KEYS parsed ${keyMap.size} valid entries, ${invalidCount} entries were ignored (missing colon or unknown permission)`,
      );
    } else if (keyMap.size > 0) {
      log.info(`HUB_API_KEYS loaded ${keyMap.size} entries`);
    }
  }

  _cachedKeyMap = keyMap;
  _cachedKeyMapSource = keysStr;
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

/** Test/dev only: clear the cached key map so a new env value is picked up. */
export function _resetApiKeyCache() {
  _cachedKeyMap = null;
  _cachedKeyMapSource = null;
}
