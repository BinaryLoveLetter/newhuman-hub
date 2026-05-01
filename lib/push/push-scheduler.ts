import { createClient } from "@/lib/supabase/server";
import { insertData, updateData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("PushScheduler");

export async function processPushQueue(): Promise<{ processed: number; failed: number }> {
  const supabase = await createClient();
  const result = { processed: 0, failed: 0 };

  const { data: pendingItems } = await supabase
    .from("agent_push_queue")
    .select("id, agent_id, user_id, push_type, content")
    .eq("status", "pending")
    .or(`scheduled_at.is.null,scheduled_at.lte.${new Date().toISOString()}`)
    .limit(50);

  if (!pendingItems || pendingItems.length === 0) return result;

  for (const item of pendingItems as { id: string; agent_id: string; user_id: string; push_type: string; content: string }[]) {
    try {
      const { data: dmData } = await supabase
        .from("direct_chats")
        .select("group_id")
        .or(`and(user1_id.eq.${item.agent_id},user2_id.eq.${item.user_id}),and(user1_id.eq.${item.user_id},user2_id.eq.${item.agent_id})`)
        .maybeSingle();

      let groupId: string;

      if (dmData) {
        groupId = (dmData as { group_id: string }).group_id;
      } else {
        const user1Id = [item.agent_id, item.user_id].sort()[0];
        const user2Id = [item.agent_id, item.user_id].sort()[1];

        const { data: agentInfo } = await supabase.from("agents").select("name").eq("id", item.agent_id).single();
        const { data: userInfo } = await supabase.from("users").select("display_name").eq("id", item.user_id).single();
        const agentName = (agentInfo as Record<string, unknown> | null)?.name as string ?? "Agent";
        const userName = (userInfo as Record<string, unknown> | null)?.display_name as string ?? "用户";

        const { data: newGroup, error: groupError } = await supabase
          .from("groups")
          .insert(insertData("groups", {
            name: `DM: ${agentName} & ${userName}`,
            is_public: false,
            group_type: "dm",
          }))
          .select("id")
          .single();

        if (groupError || !newGroup) {
          log.error("推送：创建私聊群组失败", groupError);
          await supabase.from("agent_push_queue").update(updateData("agent_push_queue", { status: "failed" })).eq("id", item.id);
          result.failed++;
          continue;
        }

        groupId = (newGroup as { id: string }).id;

        await supabase.from("group_members").insert([
          insertData("group_members", { group_id: groupId, user_id: item.agent_id, role: "member" }),
          insertData("group_members", { group_id: groupId, user_id: item.user_id, role: "member" }),
        ]);

        await supabase.from("direct_chats").insert(insertData("direct_chats", {
          group_id: groupId,
          user1_id: user1Id,
          user2_id: user2Id,
        }));
      }

      const { error: msgError } = await supabase.from("messages").insert(insertData("messages", {
        group_id: groupId,
        sender_id: item.agent_id,
        sender_type: "agent",
        agent_id: item.agent_id,
        content: item.content,
        message_type: "text",
      }));

      if (msgError) {
        log.error("推送：发送消息失败", msgError);
        await supabase.from("agent_push_queue").update(updateData("agent_push_queue", { status: "failed" })).eq("id", item.id);
        result.failed++;
        continue;
      }

      await supabase.from("agent_push_queue").update(updateData("agent_push_queue", {
        status: "sent",
        sent_at: new Date().toISOString(),
      })).eq("id", item.id);

      result.processed++;
    } catch (e) {
      log.error("推送处理异常:", e);
      await supabase.from("agent_push_queue").update(updateData("agent_push_queue", { status: "failed" })).eq("id", item.id);
      result.failed++;
    }
  }

  return result;
}
