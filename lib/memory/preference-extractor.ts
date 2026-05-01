export interface ExtractedPreference {
  content: string;
  confidence: number;
}

const PREFERENCE_PATTERNS: { regex: RegExp; template: string; confidence: number }[] = [
  { regex: /我(?:喜欢|偏好|常用|习惯用|一般用)\s*([\w.#]+)/, template: "偏好使用 $1", confidence: 0.9 },
  { regex: /我(?:不用|不喜欢|讨厌)\s*([\w.#]+)/, template: "不喜欢使用 $1", confidence: 0.9 },
  { regex: /(?:简洁|简单|精简)的?代码/, template: "偏好简洁代码风格", confidence: 0.8 },
  { regex: /(?:详细|完整|带注释)的?代码/, template: "偏好详细带注释的代码风格", confidence: 0.8 },
  { regex: /我(?:的项目?|们)(?:用|使用|基于)\s*([\w.]+)/, template: "项目使用 $1", confidence: 0.85 },
  { regex: /我(?:是|算)新手/, template: "编程经验：新手", confidence: 0.85 },
  { regex: /我(?:已经)?(?:有|写了?)\s*(\d+)\s*年/, template: "编程经验：$1年", confidence: 0.85 },
];

export function extractUserPreferences(message: string): ExtractedPreference[] {
  const preferences: ExtractedPreference[] = [];

  for (const { regex, template, confidence } of PREFERENCE_PATTERNS) {
    const match = message.match(regex);
    if (match) {
      preferences.push({
        content: template.replace("$1", match[1] || ""),
        confidence,
      });
    }
  }

  return preferences;
}

const REMEMBER_PATTERNS: RegExp[] = [
  /记住[：:]\s*(.+)/,
  /记得[：:]\s*(.+)/,
  /以后(?:要|都|总是|记得)\s*(.+)/,
  /别忘[了记]\s*(.+)/,
  /note(?:\s*(?:that|down))?[：:]\s*(.+)/i,
  /remember[：:]\s*(.+)/i,
];

export function detectRememberCommand(message: string): string | null {
  for (const pattern of REMEMBER_PATTERNS) {
    const match = message.match(pattern);
    if (match) return match[1].trim();
  }
  return null;
}
