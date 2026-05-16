import type { CheckResult } from "../types";
import type { AgentRow, AgentQuotaRow } from "@/lib/connector/types";

export function checkBasicFields(agent: AgentRow): CheckResult {
  const issues: string[] = [];
  if (!agent.name || agent.name.length < 2) issues.push("名称过短(需≥2字符)");
  if (!agent.description || agent.description.length < 10)
    issues.push("描述过短(需≥10字符)");
  if (!agent.avatar_url) issues.push("缺少头像");

  const passed = issues.length === 0;
  return {
    name: "fields.basic",
    dimension: "functionality",
    passed,
    score: passed ? 6 : Math.max(0, 6 - issues.length * 2),
    maxScore: 6,
    detail: passed ? "基础字段完整" : issues.join("; "),
    suggestion: passed ? undefined : "请完善 Agent 的名称、描述和头像",
  };
}

export function checkGreeting(agent: AgentRow): CheckResult {
  const passed = !!agent.greeting && agent.greeting.length >= 5;
  return {
    name: "fields.greeting",
    dimension: "functionality",
    passed,
    score: passed ? 4 : 0,
    maxScore: 4,
    detail: passed ? "欢迎语已设置" : "欢迎语未设置或过短(需≥5字符)",
    suggestion: passed ? undefined : "请设置一个至少5个字符的自我介绍/欢迎语",
  };
}

export function checkCapabilities(agent: AgentRow): CheckResult {
  const caps = agent.capabilities;
  const hasCapabilities =
    Array.isArray(caps) && caps.length > 0;
  return {
    name: "fields.capabilities",
    dimension: "functionality",
    passed: hasCapabilities,
    score: hasCapabilities ? 5 : 0,
    maxScore: 5,
    detail: hasCapabilities
      ? `已声明 ${(caps as unknown[]).length} 项能力`
      : "未声明任何能力",
    suggestion: hasCapabilities
      ? undefined
      : "请至少添加一项能力声明，描述 Agent 能做什么",
  };
}

export function checkBehaviors(agent: AgentRow): CheckResult {
  const behavior = agent.behavior as Record<string, unknown> | null;
  const hasTriggers =
    Array.isArray(behavior?.triggers) && (behavior?.triggers as unknown[]).length > 0;
  return {
    name: "fields.behaviors",
    dimension: "functionality",
    passed: hasTriggers,
    score: hasTriggers ? 5 : 0,
    maxScore: 5,
    detail: hasTriggers
      ? `已配置 ${(behavior?.triggers as unknown[]).length} 个行为触发器`
      : "未配置行为触发器",
    suggestion: hasTriggers ? undefined : "请至少配置一个行为触发器以定义 Agent 的响应行为",
  };
}

export function checkTokenLimits(
  agent: AgentRow,
  quota?: AgentQuotaRow | null
): CheckResult {
  if (!quota) {
    return {
      name: "quota.token_limits",
      dimension: "functionality",
      passed: false,
      score: 0,
      maxScore: 5,
      detail: "配额记录不存在",
      suggestion: "Agent 配额记录缺失，请联系管理员",
    };
  }
  const issues: string[] = [];
  if (quota.daily_token_limit <= 0) issues.push("每日 token 限制未设置");
  if (quota.daily_token_limit > 1_000_000)
    issues.push("每日 token 限制过高(>1,000,000)");
  if (quota.daily_request_limit <= 0) issues.push("每日请求限制未设置");
  if (quota.daily_request_limit > 10_000)
    issues.push("每日请求限制过高(>10,000)");

  const passed = issues.length === 0;
  return {
    name: "quota.token_limits",
    dimension: "functionality",
    passed,
    score: passed ? 5 : Math.max(0, 5 - issues.length),
    maxScore: 5,
    detail: passed ? "配额限制设置合理" : issues.join("; "),
    suggestion: passed ? undefined : "请在配额中设置合理的每日限制",
  };
}

export function runFunctionalityChecks(
  agent: AgentRow,
  quota?: AgentQuotaRow | null
): CheckResult[] {
  return [
    checkBasicFields(agent),
    checkGreeting(agent),
    checkCapabilities(agent),
    checkBehaviors(agent),
    checkTokenLimits(agent, quota),
  ];
}
