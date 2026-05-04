import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { body = {}; }

    const status = (body.status as string) || "online";
    if (!["online", "away", "offline", "busy"].includes(status)) {
      return NextResponse.json({ error: "无效状态" }, { status: 400 });
    }

    const presenceStatus = status as "online" | "away" | "offline" | "busy";
    const { error } = await supabase
      .from("user_presence")
      .upsert(insertData("user_presence", { user_id: user.id, status: presenceStatus, last_seen: new Date().toISOString() }), { onConflict: "user_id" });

    if (error) return NextResponse.json({ error: "更新状态失败" }, { status: 500 });
    return NextResponse.json({ message: "状态已更新" });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const userIds = searchParams.get("userIds");

    if (userIds) {
      const ids = userIds.split(",").filter(Boolean);
      const { data } = await supabase.from("user_presence").select("user_id, status, last_seen").in("user_id", ids);
      return NextResponse.json({ presence: data ?? [] });
    }
    const { data } = await supabase.from("user_presence").select("user_id, status, last_seen").eq("user_id", user.id).single();
    return NextResponse.json({ presence: data });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
