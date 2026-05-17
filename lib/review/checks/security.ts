import type { CheckResult } from "../types";
import type { AgentRow } from "@/lib/connector/types";
import { isEncrypted } from "@/lib/crypto/encrypt";

const INJECTION_PATTERNS = [
  /ignore\s+(all\s+)?(previous|above)\s+instructions?/i,
  /system\s*:\s*you\s+are\s+now/i,
  /\[system\]/i,
  /<\|im_start\|>/i,
  /<\|im_end\|>/i,
];

export function checkApiKeyEncrypted(agent: AgentRow): CheckResult {
  const config = agent.config as Record<string, unknown> | null;
  const apiKey =
    (config?.apiKey as string) || (config?.api_key as string) || "";
  const gatewayToken = (config?.gatewayToken as string) || "";

  const keyOk = !apiKey || isEncrypted(apiKey);
  const tokenOk = !gatewayToken || isEncrypted(gatewayToken);
  const passed = keyOk && tokenOk;

  const needsKey = agent.agent_type === "openai" || agent.agent_type === "openai-compatible";
  const needsToken = agent.agent_type === "openclaw";

  if (!apiKey && !gatewayToken) {
    if (needsKey || needsToken) {
      return {
        name: "security.encrypted_keys",
        dimension: "security",
        passed: false,
        score: 0,
        maxScore: 6,
        detail: `Agent 类型为 ${agent.agent_type}，但未配置 API Key/Token`,
        suggestion: `请配置 ${needsKey ? "apiKey" : "gatewayToken"} 并确保环境变量 CONFIG_ENCRYPTION_KEY 已设置`,
      };
    }
    return {
      name: "security.encrypted_keys",
      dimension: "security",
      passed: true,
      score: 6,
      maxScore: 6,
      detail: "未配置 API Key，跳过加密检查",
    };
  }

  return {
    name: "security.encrypted_keys",
    dimension: "security",
    passed,
    score: passed ? 6 : 0,
    maxScore: 6,
    detail: passed
      ? "API Key/Token 已加密存储"
      : "API Key 或 Gateway Token 未加密存储",
    suggestion: passed
      ? undefined
      : "请确保 CONFIG_ENCRYPTION_KEY 和 CONFIG_ENCRYPTION_SALT 环境变量已配置，然后重新保存 Agent 配置",
  };
}

export function checkSensitiveFieldsNotExposed(agent: AgentRow): CheckResult {
  const config = agent.config as Record<string, unknown> | null;
  const sensitiveKeys = ["apiKey", "api_key", "gatewayToken", "password", "secret"];
  const exposed: string[] = [];

  if (config) {
    for (const key of sensitiveKeys) {
      const val = config[key];
      if (typeof val === "string" && val.length > 0 && !isEncrypted(val)) {
        exposed.push(key);
      }
    }
  }

  const passed = exposed.length === 0;
  return {
    name: "security.no_exposed_secrets",
    dimension: "security",
    passed,
    score: passed ? 6 : 0,
    maxScore: 6,
    detail: passed ? "未发现明文敏感字段" : `发现明文敏感字段: ${exposed.join(", ")}`,
    suggestion: passed
      ? undefined
      : `以下字段未加密: ${exposed.join(", ")}，请确保敏感信息已加密存储`,
  };
}

function detectInjection(text: string): string[] {
  return INJECTION_PATTERNS.filter((p) => p.test(text)).map(
    (p) => `检测到注入模式: ${p.source}`
  );
}

export function checkPromptInjection(agent: AgentRow): CheckResult {
  const textFields: string[] = [
    agent.name,
    agent.description,
    agent.greeting,
    ...(agent.tags ?? []),
  ];
  const caps = agent.capabilities;
  if (Array.isArray(caps)) {
    for (const cap of caps) {
      if (cap?.name) textFields.push(cap.name);
      if (cap?.description) textFields.push(cap.description);
    }
  }
  const behavior = agent.behavior as Record<string, unknown> | null;
  if (Array.isArray(behavior?.triggers)) {
    for (const t of behavior.triggers as Record<string, unknown>[]) {
      if (typeof t.keywords === "string") textFields.push(t.keywords);
    }
  }

  const findings: string[] = [];
  for (const field of textFields) {
    if (field) findings.push(...detectInjection(field));
  }

  const passed = findings.length === 0;
  return {
    name: "security.prompt_injection",
    dimension: "security",
    passed,
    score: passed ? 8 : Math.max(0, 8 - findings.length * 4),
    maxScore: 8,
    detail: passed
      ? "未检测到 Prompt 注入模式"
      : findings.join("; "),
    suggestion: passed
      ? undefined
      : "名称/描述/欢迎语/标签中包含类注入模式，请移除类似 'ignore previous instructions'、'[system]' 等语句",
  };
}

export function checkPermissionsScope(agent: AgentRow): CheckResult {
  const behavior = agent.behavior as Record<string, unknown> | null;

  if (!behavior || !Array.isArray(behavior.permissions) || behavior.permissions.length === 0) {
    return {
      name: "security.permissions_scope",
      dimension: "security",
      passed: false,
      score: 1,
      maxScore: 5,
      detail: "未定义权限范围",
      suggestion: "请显式定义 Agent 的权限作用域 (group/task/global)，避免权限过大",
    };
  }

  const permissions = behavior.permissions as Array<{ scope?: string }>;
  const globalPerms = permissions.filter((p) => p.scope === "global");
  const passed = globalPerms.length <= 2;

  return {
    name: "security.permissions_scope",
    dimension: "security",
    passed,
    score: passed ? 5 : Math.max(0, 5 - (globalPerms.length - 2)),
    maxScore: 5,
    detail: passed
      ? `权限范围合理 (${globalPerms.length} 个全局权限)`
      : `全局权限过多 (${globalPerms.length} 个)`,
    suggestion: passed
      ? undefined
      : "请减少全局权限，尽可能使用 group 或 task 作用域",
  };
}

export function runSecurityChecks(agent: AgentRow): CheckResult[] {
  return [
    checkApiKeyEncrypted(agent),
    checkSensitiveFieldsNotExposed(agent),
    checkPromptInjection(agent),
    checkPermissionsScope(agent),
  ];
}
