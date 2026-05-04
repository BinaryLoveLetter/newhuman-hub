import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_DESCRIPTION_LENGTH = 2000;

export async function POST(request: NextRequest) {
  try {
    const rl = await enforceRateLimit(request, "reports");
    if (rl) return rl;

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { targetType, targetId, reason, description } = body as {
      targetType?: string;
      targetId?: string;
      reason?: string;
      description?: string;
    };

    const validTypes = ["message", "post", "comment", "agent", "user", "group"];
    const validReasons = ["spam", "harassment", "inappropriate", "violence", "fraud", "other"];

    if (!targetType || !validTypes.includes(targetType)) {
      return NextResponse.json({ error: "无效的举报类型" }, { status: 400 });
    }
    if (!targetId || !UUID_REGEX.test(targetId)) {
      return NextResponse.json({ error: "无效的举报目标ID" }, { status: 400 });
    }
    if (!reason || !validReasons.includes(reason)) {
      return NextResponse.json({ error: "无效的举报原因" }, { status: 400 });
    }
    if (description && description.length > MAX_DESCRIPTION_LENGTH) {
      return NextResponse.json({ error: "描述过长，最多2000字" }, { status: 400 });
    }

    const { data: existing } = await supabase
      .from("reports")
      .select("id")
      .eq("reporter_id", user.id)
      .eq("target_type", targetType)
      .eq("target_id", targetId)
      .eq("status", "pending")
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ error: "您已举报过该内容，请等待处理" }, { status: 409 });
    }

    const { error } = await supabase
      .from("reports")
      .insert(insertData("reports", {
        reporter_id: user.id,
        target_type: targetType,
        target_id: targetId,
        reason,
        description: (description ?? "").slice(0, MAX_DESCRIPTION_LENGTH),
      }));

    if (error) {
      return NextResponse.json({ error: "举报提交失败" }, { status: 500 });
    }

    return NextResponse.json({ message: "举报已提交" }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const rl = await enforceRateLimit(request, "reports");
    if (rl) return rl;

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const status = searchParams.get("status");
    const page = Math.max(1, parseInt(searchParams.get("page") ?? "1") || 1);
    const rawPageSize = parseInt(searchParams.get("pageSize") ?? "20") || 20;
    const pageSize = Math.min(Math.max(1, rawPageSize), 100);

    let query = supabase
      .from("reports")
      .select("id, target_type, target_id, reason, description, status, created_at, updated_at", { count: "exact" })
      .order("created_at", { ascending: false })
      .range((page - 1) * pageSize, page * pageSize - 1);

    if (status && ["pending", "reviewing", "resolved", "dismissed"].includes(status)) {
      query = query.eq("status", status);
    }

    const { data: userProfile } = await supabase
      .from("users")
      .select("role")
      .eq("id", user.id)
      .single();

    const role = (userProfile as { role: string } | null)?.role;

    if (role !== "admin") {
      query = query.eq("reporter_id", user.id);
    }

    const { data: reports, count, error } = await query;

    if (error) {
      return NextResponse.json({ error: "获取举报列表失败" }, { status: 500 });
    }

    return NextResponse.json({
      reports,
      total: count ?? 0,
      page,
      pageSize,
    });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
