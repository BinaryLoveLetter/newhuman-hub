import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { agentReviewEngine } from "@/lib/review";
import { createLogger } from "@/lib/observability/app-logger";

import { internalError } from "@/lib/http/errors";
const log = createLogger("BatchReviewAPI");
const CONCURRENCY = 3;

async function reviewWithConcurrency(
  agents: { id: string; name: string }[],
  concurrency: number
): Promise<{ agentId: string; name: string; score: number; passed: boolean; error?: string }[]> {
  const results: { agentId: string; name: string; score: number; passed: boolean; error?: string }[] = [];

  for (let i = 0; i < agents.length; i += concurrency) {
    const chunk = agents.slice(i, i + concurrency);
    const chunkResults = await Promise.allSettled(
      chunk.map(async (agent) => {
        const report = await agentReviewEngine.review(agent.id, { saveToDb: true });
        log.info("批量审查完成", { agentId: agent.id, name: agent.name, score: report.overallScore });
        return {
          agentId: agent.id,
          name: agent.name,
          score: report.overallScore,
          passed: report.passed,
        };
      })
    );

    for (let j = 0; j < chunkResults.length; j++) {
      const r = chunkResults[j];
      if (r.status === "fulfilled") {
        results.push(r.value);
      } else {
        const agent = chunk[j];
        results.push({
          agentId: agent.id,
          name: agent.name,
          score: 0,
          passed: false,
          error: r.reason instanceof Error ? r.reason.message : "未知错误",
        });
        log.error("审查失败", { agentId: agent.id, error: String(r.reason) });
      }
    }
  }

  return results;
}

export async function POST(request: NextRequest) {
  const apiKeyResult = authenticateApiKey(request, "admin");
  const isApiKeyAuth = apiKeyResult.authenticated;

  if (!isApiKeyAuth) {
    const adminCheck = await requireAdmin(request, "admin");
    if (!adminCheck.isAdmin && adminCheck.error) return adminCheck.error;
  }

  try {
    const supabase = createAdminClient();
    const { searchParams } = new URL(request.url);
    const limit = parseInt(searchParams.get("limit") || "50", 10);
    const offset = parseInt(searchParams.get("offset") || "0", 10);

    const { data: agentsRaw, error } = await supabase
      .from("agents")
      .select("id, name")
      .range(offset, offset + limit - 1)
      .order("created_at", { ascending: true });

    if (error) {
      return internalError("查询Agent列表失败");
    }

    const agents = agentsRaw as { id: string; name: string }[] | null;

    if (!agents || agents.length === 0) {
      return NextResponse.json({ message: "没有需要审查的Agent", reviewed: 0 });
    }

    const results = await reviewWithConcurrency(agents, CONCURRENCY);

    const passed = results.filter((r) => r.passed).length;

    return NextResponse.json({
      reviewed: results.length,
      passed,
      failed: results.length - passed,
      limit,
      offset,
      results,
    });
  } catch (err) {
    log.error("批量审查异常", { error: String(err) });
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
