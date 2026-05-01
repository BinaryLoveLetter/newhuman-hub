export interface MessageRelevance {
  shouldStore: boolean;
  memoryType: "short_term" | "long_term" | null;
  importance: number;
  reason: string;
}

export function scoreMessageRelevance(
  message: string,
  senderType: "user" | "agent"
): MessageRelevance {
  if (senderType === "agent") {
    return { shouldStore: false, memoryType: null, importance: 0, reason: "agent_reply" };
  }

  if (isTrivialMessage(message)) {
    return { shouldStore: false, memoryType: null, importance: 0, reason: "trivial" };
  }

  if (detectPreference(message)) {
    return {
      shouldStore: true,
      memoryType: "long_term",
      importance: 0.9,
      reason: "explicit_preference",
    };
  }

  if (detectGroupDecision(message)) {
    return {
      shouldStore: true,
      memoryType: "short_term",
      importance: 0.7,
      reason: "group_decision",
    };
  }

  if (detectTechContext(message)) {
    return {
      shouldStore: true,
      memoryType: "short_term",
      importance: 0.6,
      reason: "tech_context",
    };
  }

  return { shouldStore: false, memoryType: null, importance: 0, reason: "general_qa" };
}

function isTrivialMessage(msg: string): boolean {
  const trivial = [
    /^(你好|hi|hello|hey|嗨|谢谢|感谢|好的|ok|嗯|是的|对|没问题|收到)[\s!！.。]*$/i,
    /^(请问|帮忙|help)[\s]*$/i,
  ];
  return trivial.some(r => r.test(msg.trim()));
}

function detectPreference(msg: string): boolean {
  const patterns = [
    /我(?:喜欢|偏好|习惯|一般|常用|爱用|倾向)/,
    /我(?:不用|讨厌|不喜欢|反感)/,
    /给我?(?:用|写|生成).*(?:不要|别|不用)/,
    /(?:永远|总是|一直)(?:不要|别|用)/,
    /我的?(?:风格|习惯|规范|要求)是/,
  ];
  return patterns.some(p => p.test(msg));
}

function detectGroupDecision(msg: string): boolean {
  const patterns = [
    /(?:我们|大家|团队|项目)(?:决定|约定|规范|统一|规定)/,
    /(?:以后|之后|今后)(?:都|统一|一律|必须)/,
    /(?:规范|约定|规则|标准)是/,
  ];
  return patterns.some(p => p.test(msg));
}

function detectTechContext(msg: string): boolean {
  const patterns = [
    /(?:项目|工程|仓库)(?:用|使用|基于|跑在)\s*[\w.]+/,
    /(?:技术栈|框架|库|版本)(?:是|用|升级到)\s*[\w.]+/,
    /(?:部署|运行|环境)(?:在|用)\s*[\w.]+/,
  ];
  return patterns.some(p => p.test(msg));
}
