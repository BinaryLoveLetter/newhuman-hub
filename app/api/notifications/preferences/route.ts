import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

import { badRequest, internalError, unauthorized, validationError } from "@/lib/http/errors";
type SupabaseAny = ReturnType<Awaited<ReturnType<typeof createClient>>["from"]>;

function anyFrom(supabase: Awaited<ReturnType<typeof createClient>>, table: string): SupabaseAny {
  return supabase.from(table as never) as SupabaseAny;
}

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const table = anyFrom(supabase, "notification_preferences");
    const { data } = await table.select("user_id, task_notifications, economy_notifications, store_notifications, system_notifications, social_notifications, push_enabled, quiet_hours_start, quiet_hours_end, created_at, updated_at").eq("user_id", user.id).single();

    if (!data) {
      const { data: newData } = await table.insert({ user_id: user.id }).select().single();
      return NextResponse.json({ preferences: newData });
    }

    return NextResponse.json({ preferences: data });
  } catch {
    return NextResponse.json({ error: "获取通知偏好失败" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch {
      return validationError("请求体格式错误");
    }

    const allowedFields = [
      "task_notifications", "economy_notifications", "store_notifications",
      "system_notifications", "social_notifications", "push_enabled",
      "quiet_hours_start", "quiet_hours_end",
    ];

    const updates: Record<string, unknown> = {};
    for (const key of allowedFields) {
      if (body[key] !== undefined) updates[key] = body[key];
    }

    if (Object.keys(updates).length === 0) {
      return badRequest("没有可更新的字段");
    }

    const table = anyFrom(supabase, "notification_preferences");
    const { data, error } = await table.update(updates).eq("user_id", user.id).select().single();

    if (error) {
      if ((error as { code?: string }).code === "PGRST116") {
        const { data: newData, error: insertError } = await table.insert({ user_id: user.id, ...updates }).select().single();
        if (insertError) return internalError("更新通知偏好失败");
        return NextResponse.json({ preferences: newData });
      }
      return NextResponse.json({ error: "更新通知偏好失败" }, { status: 500 });
    }

    return NextResponse.json({ preferences: data });
  } catch {
    return NextResponse.json({ error: "更新通知偏好失败" }, { status: 500 });
  }
}
