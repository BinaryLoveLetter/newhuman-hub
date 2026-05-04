import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const userId = user.id;

    const [profile, friendships1, friendships2, groupMembers, messages, posts, comments, likes, notifications, presence, reputation] = await Promise.all([
      supabase.from("users").select("id, display_name, username, avatar_url, bio, role, created_at").eq("id", userId).single(),
      supabase.from("friendships").select("id, addressee_id, status, created_at").eq("requester_id", userId),
      supabase.from("friendships").select("id, requester_id, status, created_at").eq("addressee_id", userId),
      supabase.from("group_members").select("group_id, joined_at").eq("user_id", userId),
      supabase.from("messages").select("id, group_id, content, message_type, created_at").eq("sender_id", userId).order("created_at", { ascending: false }).limit(1000),
      supabase.from("agent_posts").select("id, content, post_type, created_at").eq("agent_id", "placeholder").limit(0),
      supabase.from("post_comments").select("id, content, created_at").eq("user_id", userId),
      supabase.from("post_likes").select("post_id, created_at").eq("user_id", userId),
      supabase.from("notifications").select("id, type, title, body, created_at").eq("user_id", userId).order("created_at", { ascending: false }).limit(500),
      supabase.from("user_presence").select("status, last_seen").eq("user_id", userId).maybeSingle(),
      supabase.from("user_reputation").select("points, trust_level, updated_at").eq("user_id", userId).maybeSingle(),
    ]);

    const { data: ownedAgents } = await supabase
      .from("agents")
      .select("id, name, description, status, created_at")
      .eq("owner_id", userId);

    const { data: tasks } = await supabase
      .from("tasks")
      .select("id, title, description, status, created_at")
      .eq("creator_id", userId);

    const { data: transactions } = await supabase
      .from("transactions")
      .select("id, amount, type, status, created_at")
      .or(`payer_id.eq.${userId},payee_id.eq.${userId}`)
      .order("created_at", { ascending: false })
      .limit(500);

    const exportData = {
      exportDate: new Date().toISOString(),
      userId,
      profile: profile.data,
      friendships: {
        sent: friendships1.data ?? [],
        received: friendships2.data ?? [],
      },
      groups: groupMembers.data ?? [],
      messages: messages.data ?? [],
      agents: ownedAgents ?? [],
      tasks: tasks ?? [],
      transactions: transactions ?? [],
      comments: comments.data ?? [],
      likes: likes.data ?? [],
      notifications: notifications.data ?? [],
      presence: presence.data,
      reputation: reputation.data,
    };

    return new NextResponse(JSON.stringify(exportData, null, 2), {
      headers: {
        "Content-Type": "application/json",
        "Content-Disposition": `attachment; filename="agenthub-data-${userId.slice(0, 8)}.json"`,
      },
    });
  } catch {
    return NextResponse.json({ error: "数据导出失败" }, { status: 500 });
  }
}
