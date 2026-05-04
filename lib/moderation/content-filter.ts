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
let fetchPromise: Promise<SensitiveWord[]> | null = null;
const CACHE_TTL = 5 * 60 * 1000;
const MAX_CONTENT_LENGTH = 10000;
const MAX_WORD_COUNT = 500;
const ZERO_WIDTH_REGEX = /[\u200B\u200C\u200D\uFEFF\u00AD]/g;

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
  if (fetchPromise) return fetchPromise;

  fetchPromise = fetchFn().finally(() => { fetchPromise = null; });
  try {
    wordCache = await fetchPromise;
    cacheExpiry = Date.now() + CACHE_TTL;
    return wordCache;
  } catch {
    wordCache = null;
    cacheExpiry = 0;
    return [];
  }
}

export function invalidateWordCache(): void {
  wordCache = null;
  cacheExpiry = 0;
}

export function moderateContent(
  content: string,
  words: SensitiveWord[]
): ModerationResult {
  if (!content || typeof content !== "string" || content.trim().length === 0) {
    return {
      isClean: true,
      action: "pass",
      filteredContent: typeof content === "string" ? content : "",
      matchedWords: [],
      maxSeverity: "low",
    };
  }

  const trimmedContent = content.length > MAX_CONTENT_LENGTH
    ? content.slice(0, MAX_CONTENT_LENGTH)
    : content;

  const limitedWords = words.slice(0, MAX_WORD_COUNT);

  const normalizedContent = trimmedContent.replace(ZERO_WIDTH_REGEX, "");
  const lowerContent = normalizedContent.toLowerCase();
  const matched: SensitiveWord[] = [];

  for (const sw of limitedWords) {
    if (!sw.word || sw.word.length === 0) continue;
    const lowerWord = sw.word.toLowerCase();
    if (lowerContent.includes(lowerWord)) {
      matched.push(sw);
    }
  }

  if (matched.length === 0) {
    return {
      isClean: true,
      action: "pass",
      filteredContent: trimmedContent,
      matchedWords: [],
      maxSeverity: "low",
    };
  }

  const severityOrder: Record<string, number> = { low: 0, medium: 1, high: 2 };
  const maxSeverity = matched.reduce((max, m) => {
    return (severityOrder[m.severity] ?? 0) > (severityOrder[max] ?? 0)
      ? m.severity
      : max;
  }, "low");

  const hasBlock = matched.some(m => m.action === "block");
  const hasReplace = matched.some(m => m.action === "replace");

  let filteredContent = trimmedContent;
  const matchedWords: string[] = [];

  for (const m of matched) {
    matchedWords.push(m.word);
    if ((m.action === "replace" || m.action === "block") && m.word.length > 0) {
      const regex = new RegExp(escapeRegex(m.word), "gi");
      filteredContent = filteredContent.replace(regex, m.replacement);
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
