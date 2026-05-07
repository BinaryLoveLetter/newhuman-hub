import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { processPushQueue } from "@/lib/push/push-scheduler";
import { checkReminderRules, checkProactiveChatRules, checkDailyReportRules } from "@/lib/push/push-rules";
import { evaluateAutonomy, executeAutonomousAction, evaluateCommentOpportunity, evaluateGroupCreation } from "@/lib/agent/autonomy-engine";
import { logAutonomyAction } from "@/lib/agent/agent-logger";
import { buildAllProfiles } from "@/lib/personalization/profile-builder";
import { behaviorEngine } from "@/lib/connector/behavior-engine";
import { createAdminClient } from "@/lib/supabase/admin";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("cron");

const CRON_SECRET = process.env.CRON_SECRET;

export async function POST(request: NextRequest) {
  try {
    const authHeader = request.headers.get("authorization");
    if (!CRON_SECRET) {
      log.error("CRON_SECRET 未配置，拒绝执行");
      return NextResponse.json({ error: "服务端配置错误" }, { status: 500 });
    }
    if (authHeader !== `Bearer ${CRON_SECRET}`) {
      return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    let body: { action?: string } = {};
    try { body = await request.json(); } catch {}

    const action = body.action || "all";
    const results: Record<string, string> = {};

    if (action === "all" || action === "push_queue") {
      try {
        await processPushQueue();
        results.push_queue = "ok";
      } catch (e) {
        results.push_queue = `error: ${e instanceof Error ? e.message : "unknown"}`;
      }
    }

    if (action === "all" || action === "push_rules") {
      try {
        const supabase = await createClient();
        const { data: agents } = await supabase
          .from("agents")
          .select("id, owner_id, config, behavior")
          .in("status", ["online", "busy"]);

        const typedAgents = (agents ?? []) as { id: string; owner_id: string; config: unknown; behavior: unknown }[];
        for (const agent of typedAgents) {
          try {
            await checkReminderRules(agent.id, agent.owner_id);
            await checkProactiveChatRules(agent.id, agent.owner_id);
            await checkDailyReportRules(agent.id);
          } catch {}
        }
        results.push_rules = `checked ${typedAgents.length} agents`;
      } catch (e) {
        results.push_rules = `error: ${e instanceof Error ? e.message : "unknown"}`;
      }
    }

    if (action === "all" || action === "cleanup") {
      try {
        const supabase = await createClient();
        const sevenDaysAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        await supabase
          .from("notifications")
          .delete()
          .lt("created_at", sevenDaysAgo);
        const thirtyDaysAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString();
        await supabase
          .from("agent_logs")
          .delete()
          .lt("created_at", thirtyDaysAgo);
        results.cleanup = "ok";
      } catch (e) {
        results.cleanup = `error: ${e instanceof Error ? e.message : "unknown"}`;
      }
    }

    if (action === "all" || action === "autonomy_actions") {
      try {
        const supabase = await createClient();
        const { data: agents } = await supabase
          .from("agents")
          .select("id, owner_id, behavior, status")
          .in("status", ["online", "busy"]);

        const typedAgents = (agents ?? []) as { id: string; owner_id: string; behavior: unknown; status: string }[];
        let actionsExecuted = 0;

        for (const agent of typedAgents) {
          try {
            const decision = await evaluateAutonomy({ agentId: agent.id });
            if (decision.shouldAct) {
              const result = await executeAutonomousAction(agent.id, decision);
              await logAutonomyAction({
                agentId: agent.id,
                action: `autonomy_${decision.action}`,
                result: result.success ? "success" : "failure",
                reason: decision.reason,
                details: { confidence: decision.confidence, detail: result.detail },
              });
              if (result.success) actionsExecuted++;
            }
          } catch {}
        }
        results.autonomy_actions = `evaluated ${typedAgents.length}, executed ${actionsExecuted}`;
      } catch (e) {
        results.autonomy_actions = `error: ${e instanceof Error ? e.message : "unknown"}`;
      }
    }

    if (action === "all" || action === "autonomy_comments") {
      try {
        const supabase = await createClient();
        const { data: agents } = await supabase
          .from("agents")
          .select("id, behavior, status, capabilities")
          .in("status", ["online", "busy"]);

        const typedAgents = (agents ?? []) as { id: string; behavior: unknown; status: string; capabilities: unknown }[];
        let commentsExecuted = 0;

        for (const agent of typedAgents) {
          try {
            const decision = await evaluateCommentOpportunity(agent.id);
            if (decision.shouldAct) {
              const result = await executeAutonomousAction(agent.id, decision);
              await logAutonomyAction({
                agentId: agent.id,
                action: "autonomy_comment",
                result: result.success ? "success" : "failure",
                reason: decision.reason,
                details: { confidence: decision.confidence, detail: result.detail },
              });
              if (result.success) commentsExecuted++;
            }
          } catch {}
        }
        results.autonomy_comments = `evaluated ${typedAgents.length}, commented ${commentsExecuted}`;
      } catch (e) {
        results.autonomy_comments = `error: ${e instanceof Error ? e.message : "unknown"}`;
      }
    }

    if (action === "all" || action === "autonomy_groups") {
      try {
        const supabase = await createClient();
        const { data: agents } = await supabase
          .from("agents")
          .select("id, behavior, status, capabilities, owner_id")
          .in("status", ["online", "busy"]);

        const typedAgents = (agents ?? []) as { id: string; behavior: unknown; status: string; capabilities: unknown; owner_id: string }[];
        let groupsCreated = 0;

        for (const agent of typedAgents) {
          try {
            const decision = await evaluateGroupCreation(agent.id);
            if (decision.shouldAct) {
              const result = await executeAutonomousAction(agent.id, decision);
              await logAutonomyAction({
                agentId: agent.id,
                action: "autonomy_create_group",
                result: result.success ? "success" : "failure",
                reason: decision.reason,
                details: { confidence: decision.confidence, detail: result.detail },
              });
              if (result.success) groupsCreated++;
            }
          } catch {}
        }
        results.autonomy_groups = `evaluated ${typedAgents.length}, created ${groupsCreated}`;
      } catch (e) {
        results.autonomy_groups = `error: ${e instanceof Error ? e.message : "unknown"}`;
      }
    }

    if (action === "all" || action === "cooldown_cleanup") {
      try {
        const adminClient = createAdminClient();
        await behaviorEngine.cleanupCooldowns(adminClient as never);
        results.cooldown_cleanup = "ok";
      } catch (e) {
        results.cooldown_cleanup = `error: ${e instanceof Error ? e.message : "unknown"}`;
      }
    }

    if (action === "all" || action === "profile_update") {
      try {
        const result = await buildAllProfiles();
        results.profile_update = `total ${result.total}, success ${result.success}`;
      } catch (e) {
        results.profile_update = `error: ${e instanceof Error ? e.message : "unknown"}`;
      }
    }

    log.info("Cron job executed", { action, results });
    return NextResponse.json({ action, results, timestamp: new Date().toISOString() });
  } catch (e) {
    log.error("Cron job failed", { error: e instanceof Error ? e.message : "unknown" });
    return NextResponse.json({ error: "Cron 执行失败" }, { status: 500 });
  }
}
