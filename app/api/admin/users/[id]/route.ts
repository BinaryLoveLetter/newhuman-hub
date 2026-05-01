// ============================================================
// 管理员用户角色管理 API
// PATCH: 修改用户角色（admin/user）
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { updateData } from "@/lib/supabase/typed-client";

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const adminCheck = await requireAdmin();
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const { id } = await params;
  const supabase = await createClient();

  let body: { role?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  if (!body.role || !["admin", "user"].includes(body.role)) {
    return NextResponse.json({ error: "无效的角色值" }, { status: 400 });
  }

  try {
    const { data, error } = await supabase
      .from("users")
      .update(updateData("users", { role: body.role as "admin" | "user", updated_at: new Date().toISOString() }))
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ user: data });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "更新用户角色失败" },
      { status: 500 }
    );
  }
}
