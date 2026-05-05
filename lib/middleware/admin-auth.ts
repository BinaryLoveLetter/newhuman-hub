import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import type { TablesRow } from "@/lib/supabase/database.types";
import { authenticateApiKey, type ApiKeyPermission } from "./api-key-auth";

export interface AdminCheckResult {
  isAdmin: boolean;
  userId: string;
  authMode: "session" | "api-key";
  permission?: ApiKeyPermission;
  error?: NextResponse;
  useAdminClient: boolean;
}

export async function requireAdmin(
  request?: NextRequest,
  apiKeyPermission: ApiKeyPermission = "readonly"
): Promise<AdminCheckResult> {
  if (request) {
    const apiKeyResult = authenticateApiKey(request, apiKeyPermission);
    if (apiKeyResult.authenticated) {
      return {
        isAdmin: true,
        userId: "api-key",
        authMode: "api-key",
        permission: apiKeyResult.permission,
        useAdminClient: true,
      };
    }

    const hasApiKeyHeader = request.headers.get("x-hub-api-key");
    if (hasApiKeyHeader) {
      return {
        isAdmin: false,
        userId: "",
        authMode: "api-key",
        error: apiKeyResult.error,
        useAdminClient: false,
      };
    }
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      isAdmin: false,
      userId: "",
      authMode: "session",
      error: NextResponse.json(
        { error: { code: "UNAUTHORIZED", message: "未授权" } },
        { status: 401 }
      ),
      useAdminClient: false,
    };
  }

  const { data: userProfile } = await supabase
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  const role = (userProfile as TablesRow<"users"> | null)?.role;

  if (role !== "admin") {
    return {
      isAdmin: false,
      userId: user.id,
      authMode: "session",
      error: NextResponse.json(
        { error: { code: "FORBIDDEN", message: "需要管理员权限" } },
        { status: 403 }
      ),
      useAdminClient: false,
    };
  }

  return { isAdmin: true, userId: user.id, authMode: "session", useAdminClient: false };
}
