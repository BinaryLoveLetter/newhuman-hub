import { createAdminClient } from "@/lib/supabase/admin";
import { insertData } from "@/lib/supabase/typed-client";
import type { Json } from "@/lib/supabase/database.types";
import { createLogger } from "@/lib/observability/app-logger";
import { runCodeQualityChecks } from "./checks/code-quality";
import { runFunctionalityChecks } from "./checks/functionality";
import { runSecurityChecks } from "./checks/security";
import { runCommunityChecks } from "./checks/community";
import type { AgentRow, AgentQuotaRow } from "@/lib/connector/types";
import type {
  CheckResult,
  ReviewReport,
  ReviewDimension,
  DimensionResult,
} from "./types";
import { REVIEW_PASS_THRESHOLD } from "./types";

const log = createLogger("AgentReview");

interface ReviewOptions {
  saveToDb?: boolean;
  reviewerId?: string;
}

function buildDimensionResult(checks: CheckResult[]): DimensionResult {
  const score = checks.reduce((sum, c) => sum + c.score, 0);
  const maxScore = checks.reduce((sum, c) => sum + c.maxScore, 0);
  return {
    score: Math.min(score, maxScore),
    maxScore,
    checks,
    passed: checks.every((c) => c.passed),
  };
}

function generateReport(
  agent: AgentRow,
  dimensions: ReviewReport["dimensions"],
  allChecks: CheckResult[],
  overallScore: number
): ReviewReport {
  const suggestions = allChecks
    .filter((c) => c.suggestion)
    .map((c) => c.suggestion!);

  return {
    agentId: agent.id,
    overallScore,
    maxScore: 100,
    dimensions,
    checks: allChecks,
    suggestions,
    passed: overallScore >= REVIEW_PASS_THRESHOLD,
    passedThreshold: REVIEW_PASS_THRESHOLD,
    generatedAt: new Date().toISOString(),
    version: 1,
  };
}

export class AgentReviewEngine {
  async review(
    agentId: string,
    options: ReviewOptions = {}
  ): Promise<ReviewReport> {
    const { saveToDb = false, reviewerId } = options;
    log.info("开始审查 Agent", { agentId });

    const supabase = createAdminClient();

    const { data: agent, error: agentError } = await supabase
      .from("agents")
      .select("*")
      .eq("id", agentId)
      .single();

    if (agentError || !agent) {
      throw new Error(`Agent 不存在: ${agentId}`);
    }

    const agentRow = agent as unknown as AgentRow;

    const { data: quota } = await supabase
      .from("agent_quotas")
      .select("*")
      .eq("agent_id", agentId)
      .single();

    const quotaRow = (quota as unknown as AgentQuotaRow) ?? undefined;

    const codeQualityChecks = this.safeRun(() =>
      runCodeQualityChecks(agentRow)
    );
    const functionalityChecks = this.safeRun(() =>
      runFunctionalityChecks(agentRow, quotaRow)
    );
    const securityChecks = this.safeRun(() => runSecurityChecks(agentRow));
    const communityChecks = this.safeRun(() => runCommunityChecks(agentRow));

    const dimensions = {
      code_quality: buildDimensionResult(codeQualityChecks),
      functionality: buildDimensionResult(functionalityChecks),
      security: buildDimensionResult(securityChecks),
      community: buildDimensionResult(communityChecks),
    };

    const allChecks = [
      ...codeQualityChecks,
      ...functionalityChecks,
      ...securityChecks,
      ...communityChecks,
    ];

    const overallScore =
      dimensions.code_quality.score +
      dimensions.functionality.score +
      dimensions.security.score +
      dimensions.community.score;

    const report = generateReport(
      agentRow,
      dimensions,
      allChecks,
      overallScore
    );

    if (saveToDb) {
      await this.saveReport(supabase, report, reviewerId);
    }

    log.info("审查完成", {
      agentId,
      overallScore,
      passed: report.passed,
      suggestions: report.suggestions.length,
    });

    return report;
  }

  async reviewDimension(
    agentId: string,
    dimension: ReviewDimension
  ): Promise<DimensionResult> {
    const supabase = createAdminClient();

    const { data: agent, error: agentError } = await supabase
      .from("agents")
      .select("*")
      .eq("id", agentId)
      .single();

    if (agentError || !agent) {
      throw new Error(`Agent 不存在: ${agentId}`);
    }

    const agentRow = agent as unknown as AgentRow;

    let checks: CheckResult[];
    switch (dimension) {
      case "code_quality":
        checks = this.safeRun(() => runCodeQualityChecks(agentRow));
        break;
      case "functionality":
        const { data: quota } = await supabase
          .from("agent_quotas")
          .select("*")
          .eq("agent_id", agentId)
          .single();
        checks = this.safeRun(() =>
          runFunctionalityChecks(
            agentRow,
            (quota as unknown as AgentQuotaRow) ?? undefined
          )
        );
        break;
      case "security":
        checks = this.safeRun(() => runSecurityChecks(agentRow));
        break;
      case "community":
        checks = this.safeRun(() => runCommunityChecks(agentRow));
        break;
      default: {
        const _exhaustive: never = dimension;
        throw new Error(`未知审查维度: ${_exhaustive}`);
      }
    }

    return buildDimensionResult(checks);
  }

  private safeRun(fn: () => CheckResult[]): CheckResult[] {
    try {
      return fn();
    } catch (err) {
      log.error("检查执行异常", {
        error: err instanceof Error ? err.message : String(err),
      });
      return [
        {
          name: "internal.error",
          dimension: "code_quality",
          passed: false,
          score: 0,
          maxScore: 1,
          detail: `检查执行异常: ${err instanceof Error ? err.message : "未知错误"}`,
          suggestion: "内部错误，请联系管理员",
        },
      ];
    }
  }

  private async saveReport(
    supabase: ReturnType<typeof createAdminClient>,
    report: ReviewReport,
    reviewerId?: string
  ): Promise<void> {
    const { error } = await supabase.from("agent_reviews").insert(
      insertData("agent_reviews", {
        agent_id: report.agentId,
        reviewer_type: "system",
        reviewer_id: reviewerId ?? null,
        overall_score: report.overallScore,
        code_quality_score: report.dimensions.code_quality.score,
        functionality_score: report.dimensions.functionality.score,
        security_score: report.dimensions.security.score,
        community_score: report.dimensions.community.score,
        checks: report.checks as unknown as Json,
        suggestions: report.suggestions as unknown as Json,
        report: JSON.stringify(report),
        passed: report.passed,
        version: report.version,
      })
    );

    if (error) {
      log.error("保存审查报告失败", { error: error.message, agentId: report.agentId });
      throw new Error(`保存审查报告失败: ${error.message}`);
    }
  }
}

export const agentReviewEngine = new AgentReviewEngine();
