import type { CheckResult } from "../types";
import type { AgentRow } from "@/lib/connector/types";
import { PROVIDER_REGISTRY } from "@/lib/connector/providers";

const BLOCKED_WORDS = ["admin", "system", "root", "moderator", "official"];
const BLOCKED_PREFIXES = ["admin-", "system-", "official-", "hub-"];

const SPAM_PATTERNS = [
  /(.)\1{9,}/,
  /^(.)\1+$/,
  /<a\s+href=/i,
  /https?:\/\/.{1,5}\s*$/,
];

export function checkNamingConvention(agent: AgentRow): CheckResult {
  const name = agent.name.toLowerCase();
  const issues: string[] = [];

  for (const word of BLOCKED_WORDS) {
    if (name === word) issues.push(`名称不能使用保留词 "${word}"`);
  }
  for (const prefix of BLOCKED_PREFIXES) {
    if (name.startsWith(prefix))
      issues.push(`名称不能以 "${prefix}" 开头`);
  }
  if (name.length < 2) issues.push("名称过短");

  const passed = issues.length === 0;
  return {
    name: "community.naming",
    dimension: "community",
    passed,
    score: passed ? 6 : Math.max(0, 6 - issues.length * 2),
    maxScore: 6,
    detail: passed ? "命名规范" : issues.join("; "),
    suggestion: passed ? undefined : "请修改 Agent 名称，避免使用保留词或冒充性前缀",
  };
}

export function checkDescriptionQuality(agent: AgentRow): CheckResult {
  const desc = agent.description || "";
  const issues: string[] = [];

  if (desc.length < 20) issues.push("描述过短(需≥20字符)");
  for (const pattern of SPAM_PATTERNS) {
    if (pattern.test(desc)) {
      issues.push("描述包含疑似垃圾信息模式");
      break;
    }
  }

  const passed = issues.length === 0;
  return {
    name: "community.description_quality",
    dimension: "community",
    passed,
    score: passed ? 6 : Math.max(0, 6 - issues.length * 3),
    maxScore: 6,
    detail: passed ? "描述质量合格" : issues.join("; "),
    suggestion: passed ? undefined : "请完善 Agent 描述，至少20个字符且不包含垃圾信息",
  };
}

export function checkTagUsage(agent: AgentRow): CheckResult {
  const tags = agent.tags || [];
  const issues: string[] = [];

  if (tags.length === 0) issues.push("未设置标签");
  if (tags.length > 20) issues.push("标签过多(最多20个)");
  if (tags.some((t) => !t || t.trim() === "")) issues.push("存在空标签");

  const passed = issues.length === 0;
  return {
    name: "community.tags",
    dimension: "community",
    passed,
    score: passed ? 5 : Math.max(0, 5 - issues.length * 2),
    maxScore: 5,
    detail: passed ? `标签规范 (${tags.length}个)` : issues.join("; "),
    suggestion: passed ? undefined : "请设置 1-20 个非空标签",
  };
}

export function checkProviderSupport(agent: AgentRow): CheckResult {
  let supported = agent.agent_type in PROVIDER_REGISTRY || agent.agent_type === "openclaw";

  if (!supported && agent.agent_type === "openai-compatible") {
    const config = agent.config as Record<string, unknown> | null;
    const providerId = config?.providerId as string | undefined;
    supported = !!providerId && providerId in PROVIDER_REGISTRY;
  }

  const displayType = agent.agent_type === "openai-compatible"
    ? (agent.config as Record<string, unknown> | null)?.providerId ?? agent.agent_type
    : agent.agent_type;

  return {
    name: "community.provider_support",
    dimension: "community",
    passed: supported,
    score: supported ? 4 : 0,
    maxScore: 4,
    detail: supported
      ? `Provider "${displayType}" 受支持`
      : `Provider "${displayType}" 不在受支持列表中`,
    suggestion: supported ? undefined : "请使用受支持的 Agent 类型/Provider",
  };
}

export function checkPublicVisibility(agent: AgentRow): CheckResult {
  const passed = agent.is_public === true;
  return {
    name: "community.public_visibility",
    dimension: "community",
    passed,
    score: passed ? 4 : 0,
    maxScore: 4,
    detail: passed ? "Agent 已公开" : "Agent 未设为公开",
    suggestion: passed ? undefined : "提交上架审核前请将 Agent 设为公开可见",
  };
}

export function runCommunityChecks(agent: AgentRow): CheckResult[] {
  return [
    checkNamingConvention(agent),
    checkDescriptionQuality(agent),
    checkTagUsage(agent),
    checkProviderSupport(agent),
    checkPublicVisibility(agent),
  ];
}
