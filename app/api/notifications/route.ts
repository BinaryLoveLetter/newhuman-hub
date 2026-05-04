// ============================================================
// 通知 API
// GET: 获取通知列表 + 未读数
// PATCH: 标记已读 / 全部已读
// POST: 创建通知（系统内部调用）
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { insertData, updateData } from "@/lib/supabase/typed-client";
import type { NotificationType } from "@/lib/supabase/database.types";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    const rl = await enforceRateLimit(request, "notification", user.id);
    if (rl) return rl;

    const url = new URL(request.url);
  const action = url.searchParams.get("action");

  if (action === "unread_count") {
    const { count } = await supabase
      .from("notifications")
      .select("*", { count: "exact", head: true })
      .eq("user_id", user.id)
      .eq("read", false);

    return NextResponse.json({ unreadCount: count ?? 0 });
  }

  const page = Math.max(1, parseInt(url.searchParams.get("page") ?? "1", 10));
  const pageSize = Math.min(50, Math.max(1, parseInt(url.searchParams.get("pageSize") ?? "20", 10)));
  const type = url.searchParams.get("type");

  let query = supabase
    .from("notifications")
    .select("*", { count: "exact" })
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .range((page - 1) * pageSize, page * pageSize - 1);

  if (type) query = query.eq("type", type);

  const { data, count } = await query;

  return NextResponse.json({
    notifications: data ?? [],
    pagination: {
      page,
      pageSize,
      total: count ?? 0,
      totalPages: Math.ceil((count ?? 0) / pageSize),
    },
  });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  let body: { action?: "mark_read" | "mark_all_read"; notificationId?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  if (body.action === "mark_all_read") {
    const { error } = await supabase
      .from("notifications")
      .update(updateData("notifications", { read: true }))
      .eq("user_id", user.id)
      .eq("read", false);

    if (error) {
      return NextResponse.json({ error: "操作失败" }, { status: 500 });
    }

    return NextResponse.json({ message: "全部已读" });
  }

  if (body.action === "mark_read" && body.notificationId) {
    const { error } = await supabase
      .from("notifications")
      .update(updateData("notifications", { read: true }))
      .eq("id", body.notificationId)
      .eq("user_id", user.id);

    if (error) {
      return NextResponse.json({ error: "操作失败" }, { status: 500 });
    }

    return NextResponse.json({ message: "已标记已读" });
  }

  return NextResponse.json({ error: "无效的 action" }, { status: 400 });
}

export async function POST(request: NextRequest) {
  const adminResult = await requireAdmin();
  if (!adminResult.isAdmin) {
    return adminResult.error ?? NextResponse.json({ error: "需要管理员权限" }, { status: 403 });
  }

  const supabase = await createClient();

  let body: {
    userId?: string;
    type?: string;
    title?: string;
    body?: string;
    link?: string;
    relatedId?: string;
    relatedType?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  if (!body.userId || !body.type || !body.title) {
    return NextResponse.json({ error: "缺少必填字段" }, { status: 400 });
  }

  const { data, error } = await supabase
    .from("notifications")
    .insert(insertData("notifications", {
      user_id: body.userId,
      type: body.type as NotificationType,
      title: body.title,
      body: body.body ?? "",
      link: body.link ?? null,
      related_id: body.relatedId ?? null,
      related_type: body.relatedType ?? null,
    }))
    .select()
    .single();

  if (error) {
    return NextResponse.json({ error: "创建通知失败" }, { status: 500 });
  }

  return NextResponse.json({ notification: data }, { status: 201 });
}
