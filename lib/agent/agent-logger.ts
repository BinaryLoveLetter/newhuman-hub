import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("AgentLogger");

export async function logAutonomyAction(params: {
  agentId: string;
  action: string;
  result: "success" | "failure" | "skipped";
  reason: string;
  details?: Record<string, unknown>;
}): Promise<void> {
  try {
    const supabase = await createClient();
    const detailsStr = params.details ? JSON.stringify(params.details) : null;
    await supabase.from("agent_logs").insert(insertData("agent_logs", {
      agent_id: params.agentId,
      direction: "outbound",
      content_preview: params.reason + (detailsStr ? ` | ${detailsStr}` : ""),
      status: params.result === "failure" ? "error" : "success",
      error_message: params.result === "failure" ? params.reason : null,
      model: params.action,
    }));
    log.info("自治行动记录", { agentId: params.agentId, action: params.action, result: params.result });
  } catch (e) {
    log.warn("自治行动记录失败", { error: e instanceof Error ? e.message : String(e) });
  }
}
