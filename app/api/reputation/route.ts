import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getUserReputation } from "@/lib/reputation/engine";
import { TRUST_LEVELS } from "@/lib/reputation/trust-levels";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

export async function GET(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "readonly");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let userId: string;
    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    if (isApiKeyAuth) {
      supabase = createAdminClient();
      const url = new URL(request.url);
      userId = url.searchParams.get("userId") || "";

      if (!userId) {
        return NextResponse.json({ error: "API Key 模式需要 userId 参数" }, { status: 400 });
      }

      const { data: userExists } = await supabase.from("users").select("id").eq("id", userId).single();
      if (!userExists) {
        return NextResponse.json({ error: "用户不存在" }, { status: 404 });
      }
    } else {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

      const rl = await enforceRateLimit(request, "global", user.id);
      if (rl) return rl;

      const url = new URL(request.url);
      userId = url.searchParams.get("userId") ?? user.id;
    }

    const reputation = await getUserReputation(userId);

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
