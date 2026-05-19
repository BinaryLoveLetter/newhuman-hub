// ============================================================
// 管理员用户角色管理 API
// PATCH: 修改用户角色（admin/user）
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { updateData } from "@/lib/supabase/typed-client";
import { getSupabaseClient } from "@/lib/supabase/client-helper";

import { internalError, validationError } from "@/lib/http/errors";
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const adminCheck = await requireAdmin(request, "admin");
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const { id } = await params;
  const supabase = await getSupabaseClient(adminCheck);

  let body: { role?: string };
  try {
    body = await request.json();
  } catch {
    return validationError("请求体格式错误");
  }

  if (!body.role || !["admin", "user"].includes(body.role)) {
    return validationError("无效的角色值");
  }

  try {
    const { data, error } = await supabase
      .from("users")
      .update(updateData("users", { role: body.role as "admin" | "user", updated_at: new Date().toISOString() }))
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return internalError("更新用户角色失败");
    }

    return NextResponse.json({ user: data });
  } catch {
    return NextResponse.json(
      { error: "更新用户角色失败" },
      { status: 500 }
    );
  }
}
