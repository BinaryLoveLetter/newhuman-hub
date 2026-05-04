interface SensitiveWord {
  word: string;
  category: string;
  severity: string;
  action: string;
  replacement: string;
}

interface ModerationResult {
  isClean: boolean;
  action: "pass" | "flag" | "block" | "replace";
  filteredContent: string;
  matchedWords: string[];
  maxSeverity: string;
}

let wordCache: SensitiveWord[] | null = null;
let cacheExpiry = 0;
const CACHE_TTL = 5 * 60 * 1000;

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function getSensitiveWords(
  fetchFn: () => Promise<SensitiveWord[]>
): Promise<SensitiveWord[]> {
  const now = Date.now();
  if (wordCache && now < cacheExpiry) {
    return wordCache;
  }
  wordCache = await fetchFn();
  cacheExpiry = now + CACHE_TTL;
  return wordCache;
}

export function invalidateWordCache(): void {
  wordCache = null;
  cacheExpiry = 0;
}

export function moderateContent(
  content: string,
  words: SensitiveWord[]
): ModerationResult {
  if (!content || content.trim().length === 0) {
    return {
      isClean: true,
      action: "pass",
      filteredContent: content,
      matchedWords: [],
      maxSeverity: "low",
    };
  }

  const lowerContent = content.toLowerCase();
  const matched: Array<{ word: SensitiveWord; index: number }> = [];

  for (const sw of words) {
    const lowerWord = sw.word.toLowerCase();
    if (lowerContent.includes(lowerWord)) {
      matched.push({ word: sw, index: lowerContent.indexOf(lowerWord) });
    }
  }

  if (matched.length === 0) {
    return {
      isClean: true,
      action: "pass",
      filteredContent: content,
      matchedWords: [],
      maxSeverity: "low",
    };
  }

  const severityOrder = { low: 0, medium: 1, high: 2 };
  const maxSeverity = matched.reduce((max, m) => {
    return severityOrder[m.word.severity as keyof typeof severityOrder] >
      severityOrder[max as keyof typeof severityOrder]
      ? m.word.severity
      : max;
  }, "low" as string);

  const hasBlock = matched.some(m => m.word.action === "block");
  const hasReplace = matched.some(m => m.word.action === "replace");

  let filteredContent = content;
  const matchedWords: string[] = [];

  for (const m of matched) {
    matchedWords.push(m.word.word);
    if (m.word.action === "replace" || m.word.action === "block") {
      const regex = new RegExp(escapeRegex(m.word.word), "gi");
      filteredContent = filteredContent.replace(regex, m.word.replacement);
    }
  }

  const action = hasBlock ? "block" : hasReplace ? "replace" : "flag";

  return {
    isClean: false,
    action,
    filteredContent,
    matchedWords: [...new Set(matchedWords)],
    maxSeverity,
  };
}

export function shouldBlockContent(result: ModerationResult): boolean {
  return result.action === "block";
}

export function getModerationSummary(result: ModerationResult): string {
  if (result.isClean) return "内容通过审核";
  const parts: string[] = [];
  if (result.matchedWords.length > 0) {
    parts.push(`匹配敏感词: ${result.matchedWords.join(", ")}`);
  }
  parts.push(`处理方式: ${result.action}`);
  parts.push(`最高严重级别: ${result.maxSeverity}`);
  return parts.join(" | ");
}
