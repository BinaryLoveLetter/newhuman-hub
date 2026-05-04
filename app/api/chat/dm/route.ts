import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

const log = createLogger("DMAPI");

export async function POST(request: NextRequest) {
  try {
    const rl = await enforceRateLimit(request, "dm_create");
    if (rl) return rl;

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { userId } = body as { userId?: string };
    if (!userId) return NextResponse.json({ error: "缺少 userId" }, { status: 400 });
    if (userId === user.id) return NextResponse.json({ error: "不能和自己私聊" }, { status: 400 });

    const { data: targetUser } = await supabase.from("users").select("id, display_name").eq("id", userId).single();
    if (!targetUser) return NextResponse.json({ error: "用户不存在" }, { status: 404 });

    const user1Id = [user.id, userId].sort()[0];
    const user2Id = [user.id, userId].sort()[1];

    const { data: existing } = await supabase
      .from("direct_chats")
      .select("group_id")
      .eq("user1_id", user1Id)
      .eq("user2_id", user2Id)
      .maybeSingle();

    if (existing) {
      return NextResponse.json({ groupId: (existing as { group_id: string }).group_id, created: false });
    }

    const { data: currentUser } = await supabase.from("users").select("display_name").eq("id", user.id).single();
    const currentName = (currentUser as Record<string, unknown> | null)?.display_name as string ?? "用户";
    const targetName = (targetUser as Record<string, unknown>).display_name as string;
    const dmName = `DM: ${currentName} & ${targetName}`;

    const { data: groupData, error: groupError } = await supabase
      .from("groups")
      .insert(insertData("groups", {
        name: dmName,
        description: "",
        is_public: false,
        group_type: "dm",
        created_by: user.id,
      }))
      .select("id")
      .single();

    if (groupError || !groupData) {
      log.error("创建私聊群组失败:", groupError);
      return NextResponse.json({ error: "创建私聊失败" }, { status: 500 });
    }

    const groupId = (groupData as { id: string }).id;

    await supabase.from("group_members").insert([
      insertData("group_members", { group_id: groupId, user_id: user.id, role: "member" }),
      insertData("group_members", { group_id: groupId, user_id: userId, role: "member" }),
    ]);

    await supabase.from("direct_chats").insert(insertData("direct_chats", {
      group_id: groupId,
      user1_id: user1Id,
      user2_id: user2Id,
    }));

    return NextResponse.json({ groupId, created: true });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function GET(_request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const { data: dms } = await supabase
      .from("direct_chats")
      .select("group_id, user1_id, user2_id, created_at, user1:users!direct_chats_user1_id_fkey(id, display_name, avatar_url), user2:users!direct_chats_user2_id_fkey(id, display_name, avatar_url)")
      .or(`user1_id.eq.${user.id},user2_id.eq.${user.id}`);

    const dmList = (dms ?? []).map((dm: Record<string, unknown>) => {
      const isUser1 = (dm as { user1_id: string }).user1_id === user.id;
      const otherUser = isUser1 ? dm.user2 : dm.user1;
      return {
        groupId: dm.group_id,
        otherUser,
        created_at: dm.created_at,
      };
    });

    return NextResponse.json({ dms: dmList });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
