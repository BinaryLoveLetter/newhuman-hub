// ============================================================
// 管理员用户管理 API
// GET: 获取用户列表
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import type { TablesRow } from "@/lib/supabase/database.types";
import { getSupabaseClient } from "@/lib/supabase/client-helper";

import { internalError } from "@/lib/http/errors";
type UserRow = TablesRow<"users">;

export async function GET(request: NextRequest) {
  const adminCheck = await requireAdmin(request, "readonly");
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const supabase = await getSupabaseClient(adminCheck);

  try {
    const url = new URL(request.url);
    const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10));
    const pageSize = Math.min(100, Math.max(1, parseInt(url.searchParams.get("pageSize") ?? "20", 10)));
    const search = url.searchParams.get("search") ?? "";

    let query = supabase
      .from("users")
      .select("*", { count: "exact" })
      .order("created_at", { ascending: false });

    if (search) {
      const escaped = search.replace(/[%_]/g, "\\$&");
      query = query.or(`username.ilike.%${escaped}%,display_name.ilike.%${escaped}%`);
    }

    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    query = query.range(from, to);

    const { data, count, error } = await query;

    if (error) {
      return internalError("查询用户列表失败");
    }

    return NextResponse.json({
      users: (data ?? []) as UserRow[],
      pagination: {
        page,
        pageSize,
        total: count ?? 0,
        totalPages: Math.ceil((count ?? 0) / pageSize),
      },
    });
  } catch {
    return NextResponse.json(
      { error: "获取用户列表失败" },
      { status: 500 }
    );
  }
}
