export type TrustLevelName = "newcomer" | "contributor" | "regular" | "veteran";

export interface TrustLevelInfo {
  name: TrustLevelName;
  minPoints: number;
  label: string;
  emoji: string;
  rateLimitMultiplier: number;
}

export const TRUST_LEVELS: TrustLevelInfo[] = [
  { name: "newcomer", minPoints: 0, label: "新手", emoji: "🆕", rateLimitMultiplier: 1.0 },
  { name: "contributor", minPoints: 100, label: "贡献者", emoji: "🌱", rateLimitMultiplier: 1.5 },
  { name: "regular", minPoints: 500, label: "活跃用户", emoji: "⭐", rateLimitMultiplier: 2.0 },
  { name: "veteran", minPoints: 2000, label: "资深用户", emoji: "🏆", rateLimitMultiplier: 3.0 },
];

export function getTrustLevel(points: number): TrustLevelInfo {
  let level = TRUST_LEVELS[0];
  for (const l of TRUST_LEVELS) {
    if (points >= l.minPoints) level = l;
  }
  return level;
}

export function getRateLimitMultiplier(trustLevel: TrustLevelName): number {
  const info = TRUST_LEVELS.find((l) => l.name === trustLevel);
  return info?.rateLimitMultiplier ?? 1.0;
}
