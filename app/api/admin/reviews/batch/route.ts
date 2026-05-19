import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { agentReviewEngine } from "@/lib/review";
import { createLogger } from "@/lib/observability/app-logger";

import { internalError } from "@/lib/http/errors";
const log = createLogger("BatchReviewAPI");

export async function POST(request: NextRequest) {
  const apiKeyResult = authenticateApiKey(request, "admin");
  const isApiKeyAuth = apiKeyResult.authenticated;

  if (!isApiKeyAuth) {
    const adminCheck = await requireAdmin(request, "admin");
    if (!adminCheck.isAdmin && adminCheck.error) return adminCheck.error;
  }

  try {
    const supabase = createAdminClient();

    const { data: agentsRaw, error } = await supabase
      .from("agents")
      .select("id, name");

    if (error) {
      return internalError("查询Agent列表失败");
    }

    const agents = agentsRaw as { id: string; name: string }[] | null;

    if (!agents || agents.length === 0) {
      return NextResponse.json({ message: "没有需要审查的Agent", reviewed: 0 });
    }

    const results: { agentId: string; name: string; score: number; passed: boolean; error?: string }[] = [];

    for (const agent of agents) {
      try {
        const report = await agentReviewEngine.review(agent.id, {
          saveToDb: true,
        });
        results.push({
          agentId: agent.id,
          name: agent.name,
          score: report.overallScore,
          passed: report.passed,
        });
        log.info("批量审查完成", { agentId: agent.id, name: agent.name, score: report.overallScore });
      } catch (err) {
        results.push({
          agentId: agent.id,
          name: agent.name,
          score: 0,
          passed: false,
          error: err instanceof Error ? err.message : "未知错误",
        });
        log.error("审查失败", { agentId: agent.id, error: String(err) });
      }
    }

    const passed = results.filter((r) => r.passed).length;

    return NextResponse.json({
      reviewed: results.length,
      passed,
      failed: results.length - passed,
      results,
    });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
