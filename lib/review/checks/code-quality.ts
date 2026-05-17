import type { CheckResult } from "../types";
import type { AgentRow } from "@/lib/connector/types";

function requiredFieldsByType(type: string): string[] {
  switch (type) {
    case "openai":
      return ["apiKey", "assistantId"];
    case "openclaw":
      return ["gatewayToken", "agentUuid"];
    case "openai-compatible":
      return ["apiKey", "baseUrl", "model", "providerId"];
    default:
      return [];
  }
}

export function checkConfigStructure(agent: AgentRow): CheckResult {
  const config = agent.config as Record<string, unknown> | null;
  const passed = config !== null && typeof config === "object" && Object.keys(config).length > 0;
  return {
    name: "config.valid_structure",
    dimension: "code_quality",
    passed,
    score: passed ? 5 : 0,
    maxScore: 5,
    detail: passed ? "配置结构有效" : "配置为空或格式无效",
    suggestion: passed ? undefined : "请为 Agent 填写有效的配置信息",
  };
}

export function checkAdapterParams(agent: AgentRow): CheckResult {
  const config = agent.config as Record<string, unknown> | null;
  const required = requiredFieldsByType(agent.agent_type);
  if (required.length === 0) {
    return {
      name: "adapter.required_params",
      dimension: "code_quality",
      passed: true,
      score: 8,
      maxScore: 8,
      detail: `Agent 类型 ${agent.agent_type} 无需特殊参数`,
    };
  }
  const missing = required.filter((key) => {
    const val = config?.[key];
    return val === undefined || val === null || val === "";
  });
  const passed = missing.length === 0;
  return {
    name: "adapter.required_params",
    dimension: "code_quality",
    passed,
    score: passed ? 8 : Math.max(0, 8 - missing.length * 3),
    maxScore: 8,
    detail: passed
      ? "Adapter 必需参数完整"
      : `缺少必需参数: ${missing.join(", ")}`,
    suggestion: passed ? undefined : `请补充以下配置: ${missing.join(", ")}`,
  };
}

export function checkModelSettings(agent: AgentRow): CheckResult {
  const config = agent.config as Record<string, unknown> | null;
  if (!config) {
    return {
      name: "model.settings",
      dimension: "code_quality",
      passed: false,
      score: 0,
      maxScore: 7,
      detail: "无法检查模型设置：配置为空",
      suggestion: "请先填写 Agent 配置",
    };
  }

  const issues: string[] = [];
  const temperature =
    (config.temperature as number | undefined) ??
    (config.Temperature as number | undefined) ??
    (config.temp as number | undefined);
  const maxTokens =
    (config.max_tokens as number | undefined) ??
    (config.maxTokens as number | undefined) ??
    (config.MaxTokens as number | undefined);

  if (temperature !== undefined && (temperature < 0 || temperature > 2)) {
    issues.push(`temperature 超出范围 (0-2): ${temperature}`);
  }
  if (maxTokens !== undefined && (maxTokens < 1 || maxTokens > 128000)) {
    issues.push(`max_tokens 超出范围 (1-128000): ${maxTokens}`);
  }

  const passed = issues.length === 0;
  return {
    name: "model.settings",
    dimension: "code_quality",
    passed,
    score: passed ? 7 : Math.max(0, 7 - issues.length * 2),
    maxScore: 7,
    detail: passed ? "模型参数在合理范围内" : issues.join("; "),
    suggestion: passed ? undefined : "请调整模型参数到合理范围",
  };
}

export function checkDuplicateConfig(agent: AgentRow): CheckResult {
  const config = agent.config as Record<string, unknown> | null;
  if (!config) {
    return {
      name: "config.duplicate_keys",
      dimension: "code_quality",
      passed: false,
      score: 0,
      maxScore: 5,
      detail: "配置为空，无法检查重复项",
    };
  }
  const conflicts: string[] = [];
  if ("maxTokens" in config && "max_tokens" in config) {
    conflicts.push("同时存在 maxTokens 和 max_tokens");
  }
  if ("MaxTokens" in config && "max_tokens" in config) {
    conflicts.push("同时存在 MaxTokens 和 max_tokens");
  }
  if ("apiKey" in config && "api_key" in config) {
    conflicts.push("同时存在 apiKey 和 api_key");
  }
  if ("temperature" in config && "Temperature" in config) {
    conflicts.push("同时存在 temperature 和 Temperature");
  }
  if ("maxTokens" in config && "MaxTokens" in config) {
    conflicts.push("同时存在 maxTokens 和 MaxTokens");
  }
  const passed = conflicts.length === 0;
  return {
    name: "config.duplicate_keys",
    dimension: "code_quality",
    passed,
    score: passed ? 5 : 0,
    maxScore: 5,
    detail: passed ? "无冲突配置项" : conflicts.join("; "),
    suggestion: passed ? undefined : "请移除重复的配置项，统一使用一种命名",
  };
}

export function runCodeQualityChecks(agent: AgentRow): CheckResult[] {
  return [
    checkConfigStructure(agent),
    checkAdapterParams(agent),
    checkModelSettings(agent),
    checkDuplicateConfig(agent),
  ];
}
