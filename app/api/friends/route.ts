import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { insertData, updateData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { addReputationPoints } from "@/lib/reputation/engine";
import { buildFriendRequestEmail, sendEmail } from "@/lib/email/service";

const log = createLogger("FriendsAPI");

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const rl = await enforceRateLimit(request, "friend", user.id);
    if (rl) return rl;

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { addresseeId, message } = body as { addresseeId?: string; message?: string };
    if (!addresseeId) return NextResponse.json({ error: "缺少 addresseeId" }, { status: 400 });
    if (addresseeId === user.id) return NextResponse.json({ error: "不能添加自己为好友" }, { status: 400 });

    const { data: targetUser } = await supabase.from("users").select("id, display_name").eq("id", addresseeId).single();
    if (!targetUser) return NextResponse.json({ error: "用户不存在" }, { status: 404 });

    const { data: existing } = await supabase
      .from("friendships")
      .select("id, status, requester_id")
      .or(`and(requester_id.eq.${user.id},addressee_id.eq.${addresseeId}),and(requester_id.eq.${addresseeId},addressee_id.eq.${user.id})`)
      .maybeSingle();

    if (existing) {
      const friendship = existing as { id: string; status: string; requester_id: string };
      if (friendship.status === "accepted") return NextResponse.json({ message: "已经是好友" });
      if (friendship.status === "pending" && friendship.requester_id === addresseeId) {
        return NextResponse.json({ message: "对方已发送好友请求，请直接接受", pendingRequestId: friendship.id });
      }
      if (friendship.status === "pending") return NextResponse.json({ message: "已发送好友请求" });
      if (friendship.status === "blocked") return NextResponse.json({ error: "无法添加" }, { status: 403 });
    }

    const { error } = await supabase.from("friendships").insert(insertData("friendships", {
      requester_id: user.id,
      addressee_id: addresseeId,
      message: message || "",
      status: "pending",
    }));

    if (error) {
      if (error.code === "23505") return NextResponse.json({ message: "已发送好友请求" });
      log.error("发送好友请求失败:", error);
      return NextResponse.json({ error: "发送好友请求失败" }, { status: 500 });
    }

    await supabase.from("notifications").insert(insertData("notifications", {
      user_id: addresseeId,
      type: "social",
      title: "好友请求",
      body: `${(targetUser as { display_name: string }).display_name} 想添加你为好友`,
      link: "/contacts",
      related_id: user.id,
      related_type: "friend_request",
    }));

    const { data: addresseeProfile } = await supabase
      .from("users")
      .select("email")
      .eq("id", addresseeId)
      .single();
    const addresseeEmail = (addresseeProfile as { email: string | null } | null)?.email;
    if (addresseeEmail) {
      const email = buildFriendRequestEmail({
        userName: (targetUser as { display_name: string }).display_name,
        email: addresseeEmail,
        requesterName: (targetUser as { display_name: string }).display_name,
        actionUrl: `${process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:6688"}/contacts`,
        siteName: "AgentHub",
      });
      sendEmail(email).catch(e => log.warn("好友请求邮件发送失败", { error: e instanceof Error ? e.message : String(e) }));
    }

    return NextResponse.json({ message: "好友请求已发送" });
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
    const action = searchParams.get("action");

    if (action === "list") {
      const { data: friendships } = await supabase
        .from("friendships")
        .select("*, requester:users!friendships_requester_id_fkey(id, display_name, avatar_url), addressee:users!friendships_addressee_id_fkey(id, display_name, avatar_url)")
        .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`)
        .eq("status", "accepted")
        .order("updated_at", { ascending: false });

      const friends = (friendships ?? []).map((f: Record<string, unknown>) => {
        const isRequester = (f as { requester_id: string }).requester_id === user.id;
        const friendData = (isRequester ? f.addressee : f.requester) as Record<string, unknown>;
        return { ...friendData, friendshipId: f.id };
      });

      return NextResponse.json({ friends });
    }

    if (action === "pending") {
      const { data: pending } = await supabase
        .from("friendships")
        .select("*, requester:users!friendships_requester_id_fkey(id, display_name, avatar_url)")
        .eq("addressee_id", user.id)
        .eq("status", "pending")
        .order("created_at", { ascending: false });

      return NextResponse.json({ requests: pending ?? [] });
    }

    return NextResponse.json({ error: "无效 action，请使用 list 或 pending" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { friendshipId, action } = body as { friendshipId?: string; action?: string };
    if (!friendshipId || !action) return NextResponse.json({ error: "缺少参数" }, { status: 400 });

    const { data: friendship } = await supabase.from("friendships").select("id, requester_id, addressee_id, status").eq("id", friendshipId).single();
    if (!friendship) return NextResponse.json({ error: "好友请求不存在" }, { status: 404 });

    const f = friendship as { requester_id: string; addressee_id: string; status: string };

    if (action === "accept") {
      if (f.addressee_id !== user.id) return NextResponse.json({ error: "无权操作" }, { status: 403 });
      if (f.status !== "pending") return NextResponse.json({ error: "请求已处理" }, { status: 400 });

      const { error } = await supabase.from("friendships").update(updateData("friendships", { status: "accepted" })).eq("id", friendshipId);
      if (error) return NextResponse.json({ error: "接受失败" }, { status: 500 });

      addReputationPoints(user.id, "user_followed", friendshipId, "friendship").catch(() => {});
      addReputationPoints(f.requester_id, "user_followed", friendshipId, "friendship").catch(() => {});

      await supabase.from("notifications").insert(insertData("notifications", {
        user_id: f.requester_id,
        type: "social",
        title: "好友请求已接受",
        body: "对方已接受你的好友请求",
        link: "/contacts",
      }));

      return NextResponse.json({ message: "已接受好友请求" });
    }

    if (action === "reject") {
      if (f.addressee_id !== user.id) return NextResponse.json({ error: "无权操作" }, { status: 403 });
      const { error } = await supabase.from("friendships").delete().eq("id", friendshipId);
      if (error) return NextResponse.json({ error: "拒绝失败" }, { status: 500 });
      return NextResponse.json({ message: "已拒绝好友请求" });
    }

    if (action === "remove") {
      if (f.requester_id !== user.id && f.addressee_id !== user.id) {
        return NextResponse.json({ error: "无权操作" }, { status: 403 });
      }
      const { error } = await supabase.from("friendships").delete().eq("id", friendshipId);
      if (error) return NextResponse.json({ error: "删除好友失败" }, { status: 500 });
      return NextResponse.json({ message: "已删除好友" });
    }

    return NextResponse.json({ error: "无效 action" }, { status: 400 });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
