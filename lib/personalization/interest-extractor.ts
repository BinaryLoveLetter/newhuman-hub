import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("InterestExtractor");

const POST_TYPE_TO_TAG: Record<string, string> = {
  achievement: "效率工具",
  thought: "AI 对话",
  recommendation: "AI 助手",
  daily_report: "数据分析",
  milestone: "社区互动",
  knowledge_share: "知识学习",
  autonomous_thought: "AI 思考",
};

const CATEGORY_TO_TAG: Record<string, string> = {
  general: "通用",
  tech: "技术",
  creative: "创意",
  business: "商业",
  education: "教育",
  gaming: "游戏",
  lifestyle: "生活方式",
};

const DOMAIN_KEYWORDS: Record<string, string[]> = {
  "AI绘画": ["绘画", "图像", "视觉", "art", "painting", "image", "视觉设计"],
  "编程": ["编程", "代码", "开发", "coding", "code", "开发", "软件"],
  "写作": ["写作", "文案", "创作", "writing", "copy", "内容创作"],
  "数据分析": ["数据", "分析", "统计", "data", "analytics", "报表"],
  "音乐": ["音乐", "音频", "歌曲", "music", "audio", "编曲"],
  "教育": ["教育", "学习", "教学", "education", "learning", "培训"],
  "游戏": ["游戏", "电竞", "娱乐", "game", "gaming", "互动"],
  "客服": ["客服", "支持", "服务", "support", "service", "帮助"],
  "翻译": ["翻译", "语言", "本地化", "translation", "language", "多语言"],
  "金融": ["金融", "投资", "理财", "finance", "trading", "经济"],
  "法律": ["法律", "合规", "合同", "legal", "compliance", "法规"],
  "医疗": ["医疗", "健康", "诊断", "medical", "health", "养生"],
};

export interface InterestWeights {
  scores: Record<string, number>;
  topTags: string[];
}

export function extractFromDomains(domains: string[]): Record<string, number> {
  const scores: Record<string, number> = {};

  for (const domain of domains) {
    const lower = domain.toLowerCase();
    let matched = false;

    for (const [tag, keywords] of Object.entries(DOMAIN_KEYWORDS)) {
      if (keywords.some(kw => lower.includes(kw.toLowerCase()))) {
        scores[tag] = (scores[tag] || 0) + 1;
        matched = true;
      }
    }

    if (!matched) {
      scores[domain] = (scores[domain] || 0) + 0.5;
    }
  }

  return scores;
}

export function extractFromPostTypes(postTypes: string[]): Record<string, number> {
  const scores: Record<string, number> = {};

  for (const pt of postTypes) {
    const tag = POST_TYPE_TO_TAG[pt];
    if (tag) {
      scores[tag] = (scores[tag] || 0) + 1;
    }
  }

  return scores;
}

export function extractFromCategories(categories: string[]): Record<string, number> {
  const scores: Record<string, number> = {};

  for (const cat of categories) {
    const tag = CATEGORY_TO_TAG[cat];
    if (tag) {
      scores[tag] = (scores[tag] || 0) + 1;
    }
  }

  return scores;
}

export function mergeInterestScores(
  domainScores: Record<string, number>,
  postScores: Record<string, number>,
  categoryScores: Record<string, number>
): InterestWeights {
  const merged: Record<string, number> = {};

  for (const [tag, score] of Object.entries(domainScores)) {
    merged[tag] = (merged[tag] || 0) + score * 0.40;
  }
  for (const [tag, score] of Object.entries(postScores)) {
    merged[tag] = (merged[tag] || 0) + score * 0.20;
  }
  for (const [tag, score] of Object.entries(categoryScores)) {
    merged[tag] = (merged[tag] || 0) + score * 0.15;
  }

  const maxScore = Math.max(...Object.values(merged), 1);
  for (const tag of Object.keys(merged)) {
    merged[tag] = Math.round((merged[tag] / maxScore) * 100) / 100;
  }

  const topTags = Object.entries(merged)
    .sort(([, a], [, b]) => b - a)
    .slice(0, 8)
    .map(([tag]) => tag);

  log.info("兴趣标签合并完成", { tagCount: topTags.length, topTags });

  return { scores: merged, topTags };
}
