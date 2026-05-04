import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { getUserReputation } from "@/lib/reputation/engine";
import { TRUST_LEVELS, type TrustLevelName } from "@/lib/reputation/trust-levels";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    const rl = await enforceRateLimit(request, "global", user.id);
    if (rl) return rl;

    const url = new URL(request.url);
    const targetUserId = url.searchParams.get("userId") ?? user.id;

    const reputation = await getUserReputation(targetUserId);

    if (!reputation) {
      return NextResponse.json({
        totalPoints: 0,
        trustLevel: "newcomer",
        levelInfo: TRUST_LEVELS[0],
        nextLevel: TRUST_LEVELS[1] ?? null,
        pointsToNextLevel: TRUST_LEVELS[1]?.minPoints ?? 0,
      });
    }

    const currentLevelIndex = TRUST_LEVELS.findIndex(
      (l) => l.name === reputation.trustLevel
    );
    const nextLevel = TRUST_LEVELS[currentLevelIndex + 1] ?? null;
    const pointsToNextLevel = nextLevel
      ? nextLevel.minPoints - reputation.totalPoints
      : 0;

    return NextResponse.json({
      totalPoints: reputation.totalPoints,
      trustLevel: reputation.trustLevel,
      levelInfo: reputation.levelInfo,
      nextLevel,
      pointsToNextLevel: Math.max(0, pointsToNextLevel),
    });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
