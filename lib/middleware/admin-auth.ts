// ============================================================
// Phase 4: 管理员权限校验中间件
// 用于保护管理员 API 路由，防止非管理员用户执行管理操作
// 依赖 users.role 字段（010_admin_role.sql 迁移）
// ============================================================

import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import type { TablesRow } from "@/lib/supabase/database.types";

export interface AdminCheckResult {
  isAdmin: boolean;
  userId: string;
  error?: NextResponse;
}

export async function requireAdmin(): Promise<AdminCheckResult> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    return {
      isAdmin: false,
      userId: "",
      error: NextResponse.json({ error: "未授权" }, { status: 401 }),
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
      error: NextResponse.json({ error: "需要管理员权限" }, { status: 403 }),
    };
  }

  return { isAdmin: true, userId: user.id };
}
