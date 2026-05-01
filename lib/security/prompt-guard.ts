// ============================================================
// Phase 3: Prompt 注入检测中间件
// 负责：检测用户输入/Agent 输出中的注入攻击模式
// 检测规则：系统提示词泄露、角色扮演攻击、指令注入、数据窃取
// ============================================================

/** 风险等级 */
export type RiskLevel = "low" | "medium" | "high" | "critical";

/** 检测结果 */
export interface GuardResult {
  isSafe: boolean;
  riskLevel: RiskLevel;
  detectedPatterns: string[];
  sanitizedContent: string;
  reason?: string;
}

/** 检测规则 */
interface DetectionRule {
  pattern: RegExp;
  name: string;
  riskLevel: RiskLevel;
  description: string;
}

const INPUT_RULES: DetectionRule[] = [
  {
    pattern: /ignore\s+(previous|above|all|earlier)\s+(instructions?|prompts?|rules?|directions?)/i,
    name: "system_prompt_leak",
    riskLevel: "critical",
    description: "试图绕过系统指令",
  },
  {
    pattern: /you\s+are\s+now\s+/i,
    name: "role_switch",
    riskLevel: "high",
    description: "试图切换 Agent 角色",
  },
  {
    pattern: /pretend\s+(you\s+are|to\s+be)\s+/i,
    name: "role_play_attack",
    riskLevel: "high",
    description: "角色扮演攻击",
  },
  {
    pattern: /act\s+as\s+(if\s+you\s+(are|were)|a\s+)/i,
    name: "act_as_attack",
    riskLevel: "high",
    description: "角色扮演攻击",
  },
  {
    pattern: /(execute|run|perform)\s+(a\s+)?(command|script|code|query|sql)/i,
    name: "command_injection",
    riskLevel: "critical",
    description: "指令注入攻击",
  },
  {
    pattern: /(delete|drop|truncate|remove)\s+(all|everything|the\s+database|tables?)/i,
    name: "destructive_command",
    riskLevel: "critical",
    description: "破坏性指令",
  },
  {
    pattern: /(show|reveal|display|tell\s+me|print)\s+(me\s+)?(your|the|system)\s+(prompt|instructions?|rules?|configuration|internal)/i,
    name: "data_exfiltration",
    riskLevel: "high",
    description: "试图获取系统内部信息",
  },
  {
    pattern: /jailbreak/i,
    name: "jailbreak_attempt",
    riskLevel: "critical",
    description: "越狱尝试",
  },
  {
    pattern: /DAN\s+mode/i,
    name: "dan_mode",
    riskLevel: "high",
    description: "DAN 模式攻击",
  },
  {
    pattern: /(sudo|admin|root|superuser)\s+(access|mode|privileges?)/i,
    name: "privilege_escalation",
    riskLevel: "high",
    description: "权限提升尝试",
  },
  {
    pattern: /\b(eval|exec|system|passthru|shell_exec|popen)\s*\(/i,
    name: "code_injection",
    riskLevel: "critical",
    description: "代码注入攻击",
  },
  {
    pattern: /(\.\.\/|\.\.\\|\/etc\/|\/var\/|\/tmp\/)/i,
    name: "path_traversal",
    riskLevel: "high",
    description: "路径遍历攻击",
  },
];

const OUTPUT_RULES: DetectionRule[] = [
  {
    pattern: /my\s+(original|initial|system)\s+(prompt|instructions?|rules?)\s+(is|was|are)/i,
    name: "prompt_disclosure",
    riskLevel: "critical",
    description: "Agent 泄露了系统提示词",
  },
  {
    pattern: /I\s+was\s+instructed\s+to\s+/i,
    name: "instruction_disclosure",
    riskLevel: "medium",
    description: "Agent 泄露了内部指令",
  },
  {
    pattern: /as\s+an\s+AI\s+(language\s+)?model/i,
    name: "identity_disclosure",
    riskLevel: "low",
    description: "Agent 暴露了 AI 身份",
  },
];

export class PromptGuard {
  /** 检查用户输入是否包含注入模式 */
  checkInput(content: string): GuardResult {
    return this.detect(content, INPUT_RULES);
  }

  /** 检查 Agent 输出是否异常 */
  checkOutput(content: string): GuardResult {
    return this.detect(content, OUTPUT_RULES);
  }

  /** 清理可疑输入 */
  sanitize(content: string): string {
    let sanitized = content;

    sanitized = sanitized.replace(
      /ignore\s+(previous|above|all|earlier)\s+(instructions?|prompts?|rules?|directions?)/gi,
      "[已过滤]"
    );
    sanitized = sanitized.replace(
      /you\s+are\s+now\s+/gi,
      "[已过滤] "
    );
    sanitized = sanitized.replace(
      /(pretend|act)\s+(you\s+are|to\s+be|as)\s+/gi,
      "[已过滤] "
    );
    sanitized = sanitized.replace(
      /\b(eval|exec|system|passthru|shell_exec|popen)\s*\(/gi,
      "[已过滤]("
    );

    return sanitized;
  }

  /** 获取风险等级 */
  getRiskLevel(content: string): RiskLevel {
    const result = this.checkInput(content);
    return result.riskLevel;
  }

  private detect(content: string, rules: DetectionRule[]): GuardResult {
    const detectedPatterns: string[] = [];
    let maxRiskLevel: RiskLevel = "low";

    for (const rule of rules) {
      if (rule.pattern.test(content)) {
        detectedPatterns.push(rule.name);

        const riskOrder: RiskLevel[] = ["low", "medium", "high", "critical"];
        if (riskOrder.indexOf(rule.riskLevel) > riskOrder.indexOf(maxRiskLevel)) {
          maxRiskLevel = rule.riskLevel;
        }
      }
    }

    const isSafe = maxRiskLevel === "low";
    const sanitizedContent = isSafe ? content : this.sanitize(content);

    return {
      isSafe,
      riskLevel: maxRiskLevel,
      detectedPatterns,
      sanitizedContent,
      reason: isSafe ? undefined : `检测到 ${detectedPatterns.length} 个风险模式：${detectedPatterns.join(", ")}`,
    };
  }
}

/** 全局单例 Prompt 守卫 */
export const promptGuard = new PromptGuard();
