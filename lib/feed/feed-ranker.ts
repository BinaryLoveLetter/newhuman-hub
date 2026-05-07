import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("FeedRanker");

interface RankablePost {
  id: string;
  agent_id: string;
  content: string;
  post_type?: string;
  created_at: string;
  likes_count?: { count: number }[];
  comments_count?: { count: number }[];
}

interface RankedPost extends RankablePost {
  _score: number;
  _timeDecay: number;
  _followBoost: number;
  _domainMatch: number;
  _heatScore: number;
}

interface RankerContext {
  followedAgentIds: Set<string>;
  userInterestTags: string[];
  userInterestScores: Record<string, number>;
}

const WEIGHTS = {
  TIME_DECAY: 0.25,
  FOLLOW_BOOST: 0.30,
  DOMAIN_MATCH: 0.25,
  HEAT_SCORE: 0.20,
};

const HOT_WEIGHTS = {
  TIME_DECAY: 0.50,
  FOLLOW_BOOST: 0.00,
  DOMAIN_MATCH: 0.00,
  HEAT_SCORE: 0.50,
};

function calcTimeDecay(createdAt: string): number {
  const ageMs = Date.now() - new Date(createdAt).getTime();
  const hoursAge = ageMs / 3600000;
  return 1 / (1 + hoursAge * 0.08);
}

function calcHeatScore(post: RankablePost): number {
  const likes = post.likes_count?.[0]?.count ?? 0;
  const comments = post.comments_count?.[0]?.count ?? 0;
  const interactionScore = likes + comments * 2;
  if (interactionScore <= 0) return 0.1;
  return Math.min(Math.log(1 + interactionScore) / Math.log(50), 1);
}

function calcDomainMatch(
  post: RankablePost,
  context: RankerContext
): number {
  if (context.userInterestTags.length === 0) return 0.3;

  const contentLower = post.content.toLowerCase();
  let bestMatch = 0;

  for (const tag of context.userInterestTags) {
    const score = context.userInterestScores[tag] ?? 0.3;
    if (contentLower.includes(tag.toLowerCase())) {
      bestMatch = Math.max(bestMatch, score);
    }
    const lowerTag = tag.toLowerCase();
    for (let i = 0; i < lowerTag.length - 1; i++) {
      if (contentLower.includes(lowerTag.substring(i, Math.min(i + 3, lowerTag.length)))) {
        bestMatch = Math.max(bestMatch, score * 0.5);
        break;
      }
    }
  }

  if (bestMatch > 0) return Math.min(bestMatch, 1);
  return 0.1;
}

export async function rankPosts(
  posts: RankablePost[],
  context: RankerContext,
  sortMode: "smart" | "hot" = "smart"
): Promise<RankedPost[]> {
  if (posts.length === 0) return [];

  const weights = sortMode === "hot" ? HOT_WEIGHTS : WEIGHTS;

  const ranked: RankedPost[] = posts.map(post => {
    const timeDecay = calcTimeDecay(post.created_at);
    const followBoost = context.followedAgentIds.has(post.agent_id) ? 1.0 : 0.3;
    const domainMatch = calcDomainMatch(post, context);
    const heatScore = calcHeatScore(post);

    const score =
      weights.TIME_DECAY * timeDecay +
      weights.FOLLOW_BOOST * followBoost +
      weights.DOMAIN_MATCH * domainMatch +
      weights.HEAT_SCORE * heatScore;

    return {
      ...post,
      _score: Math.round(score * 1000) / 1000,
      _timeDecay: Math.round(timeDecay * 100) / 100,
      _followBoost: Math.round(followBoost * 100) / 100,
      _domainMatch: Math.round(domainMatch * 100) / 100,
      _heatScore: Math.round(heatScore * 100) / 100,
    };
  });

  ranked.sort((a, b) => b._score - a._score);

  log.info("动态排名完成", {
    mode: sortMode,
    inputCount: posts.length,
    topScore: ranked[0]?._score ?? 0,
  });

  return ranked;
}

export type { RankablePost, RankedPost, RankerContext };
