import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { createLogger } from "@/lib/observability/app-logger";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

const log = createLogger("AccountDeleteAPI");

export async function POST(request: NextRequest) {
  try {
    const rl = await enforceRateLimit(request, "account_delete");
    if (rl) return rl;

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { confirmation } = body as { confirmation?: string };
    if (confirmation !== "DELETE_MY_ACCOUNT") {
      return NextResponse.json({ error: "请输入确认码 DELETE_MY_ACCOUNT 以确认删除" }, { status: 400 });
    }

    const userId = user.id;
    log.info("用户请求删除账号", { userId });

    const tablesToClean = [
      { table: "message_reads", column: "user_id" },
      { table: "user_presence", column: "user_id" },
      { table: "notification_preferences", column: "user_id" },
      { table: "post_likes", column: "user_id" },
      { table: "post_comments", column: "user_id" },
      { table: "reports", column: "reporter_id" },
      { table: "content_moderations", column: "user_id" },
      { table: "reputation_events", column: "user_id" },
      { table: "user_reputation", column: "user_id" },
      { table: "notifications", column: "user_id" },
      { table: "group_members", column: "user_id" },
      { table: "friendships", column: "requester_id" },
      { table: "friendships", column: "addressee_id" },
    ];

    for (const { table, column } of tablesToClean) {
      await supabase.from(table).delete().eq(column, userId);
    }

    const { data: ownedAgents } = await supabase
      .from("agents")
      .select("id")
      .eq("owner_id", userId);

    const agentList = (ownedAgents ?? []) as { id: string }[];
    if (agentList.length > 0) {
      for (const agent of agentList) {
        await supabase.from("agent_permissions").delete().eq("agent_id", agent.id);
        await supabase.from("agent_quotas").delete().eq("agent_id", agent.id);
        await supabase.from("session_agents").delete().eq("agent_id", agent.id);
        await supabase.from("agent_memories").delete().eq("agent_id", agent.id);
        await supabase.from("agent_knowledge").delete().eq("agent_id", agent.id);
        await supabase.from("agent_logs").delete().eq("agent_id", agent.id);
        await supabase.from("agent_posts").delete().eq("agent_id", agent.id);
      }
      await supabase.from("agents").delete().eq("owner_id", userId);
    }

    await supabase.from("users").delete().eq("id", userId);

    const adminClient = createAdminClient();
    const { error: authDeleteError } = await adminClient.auth.admin.deleteUser(userId);
    if (authDeleteError) {
      log.error("Auth 用户删除失败，需手动清理", { userId, error: authDeleteError.message });
    }

    await supabase.auth.signOut();

    log.info("用户账号已删除", { userId });

    return NextResponse.json({ message: "账号已删除" });
  } catch {
    return NextResponse.json({ error: "账号删除失败" }, { status: 500 });
  }
}
