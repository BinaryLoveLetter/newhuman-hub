import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

import { unauthorized } from "@/lib/http/errors";
import { handleApiError } from "@/lib/http/handle-error";
export async function GET(request: NextRequest) {
  try {
    const rl = await enforceRateLimit(request, "data_export");
    if (rl) return rl;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const userId = user.id;

    const [profile, friendships1, friendships2, groupMembers, messages, comments, likes, notifications, presence, reputation] = await Promise.all([
      supabase.from("users").select("id, display_name, username, avatar_url, bio, role, created_at").eq("id", userId).single(),
      supabase.from("friendships").select("id, addressee_id, status, created_at").eq("requester_id", userId).limit(500),
      supabase.from("friendships").select("id, requester_id, status, created_at").eq("addressee_id", userId).limit(500),
      supabase.from("group_members").select("group_id, joined_at").eq("user_id", userId).limit(200),
      supabase.from("messages").select("id, group_id, content, message_type, created_at").eq("sender_id", userId).order("created_at", { ascending: false }).limit(1000),
      supabase.from("post_comments").select("id, content, created_at").eq("user_id", userId).limit(500),
      supabase.from("post_likes").select("post_id, created_at").eq("user_id", userId).limit(1000),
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
      .eq("creator_id", userId)
      .limit(200);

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
        "Content-Disposition": "attachment; filename=agenthub-data-export.json",
        "Cache-Control": "no-store, no-cache, must-revalidate",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (err) {
    return handleApiError(err, request, undefined, "数据导出失败");
  }
}
