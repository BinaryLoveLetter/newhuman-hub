import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { messageIds } = body as { messageIds?: string[] };
    if (!messageIds || !Array.isArray(messageIds) || messageIds.length === 0) {
      return NextResponse.json({ error: "缺少 messageIds" }, { status: 400 });
    }

    const reads = messageIds
      .filter(id => typeof id === "string")
      .map(messageId => insertData("message_reads", { message_id: messageId, user_id: user.id }));

    const { error } = await supabase.from("message_reads").insert(reads);
    if (error) {
      if (error.code === "23505") return NextResponse.json({ message: "部分消息已标记已读" });
      return NextResponse.json({ error: "标记已读失败" }, { status: 500 });
    }

    return NextResponse.json({ message: "已标记已读", count: reads.length });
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
    const groupId = searchParams.get("groupId");
    if (!groupId) return NextResponse.json({ error: "缺少 groupId" }, { status: 400 });

    const { data: membership } = await supabase
      .from("group_members")
      .select("user_id")
      .eq("group_id", groupId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (!membership) {
      return NextResponse.json({ error: "无权访问此群组" }, { status: 403 });
    }

    const { data: messages } = await supabase
      .from("messages")
      .select("id")
      .eq("group_id", groupId)
      .neq("sender_id", user.id);

    const msgIds = (messages ?? []).map((m: Record<string, unknown>) => m.id as string);
    if (msgIds.length === 0) return NextResponse.json({ readIds: [], unreadIds: [] });

    const { data: reads } = await supabase
      .from("message_reads")
      .select("message_id")
      .eq("user_id", user.id)
      .in("message_id", msgIds);

    const readSet = new Set((reads ?? []).map((r: Record<string, unknown>) => r.message_id as string));
    const readIds = msgIds.filter(id => readSet.has(id));
    const unreadIds = msgIds.filter(id => !readSet.has(id));

    return NextResponse.json({ readIds, unreadIds });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
