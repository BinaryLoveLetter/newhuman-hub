import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getClientIP } from "@/lib/rate-limit/limiter";
import { rateLimitResponse, withRateLimitHeaders } from "@/lib/rate-limit/headers";
import type { RateLimitRuleName } from "@/lib/rate-limit/config";
import type { TrustLevelName } from "@/lib/reputation/trust-levels";

export async function enforceRateLimit(
  request: NextRequest,
  ruleName: RateLimitRuleName,
  userId?: string,
  trustLevel?: TrustLevelName
): Promise<NextResponse | null> {
  const isAnon = !userId;
  const identifier = userId ?? getClientIP(request);
  const result = await checkRateLimit(ruleName, identifier, isAnon, trustLevel);
  if (!result.success) {
    return rateLimitResponse(result);
  }
  return null;
}

export function addRateLimitHeaders(
  response: NextResponse,
  request: NextRequest,
  ruleName: RateLimitRuleName,
  userId?: string,
  trustLevel?: TrustLevelName
): Promise<NextResponse> {
  return (async () => {
    const isAnon = !userId;
    const identifier = userId ?? getClientIP(request);
    const result = await checkRateLimit(ruleName, identifier, isAnon, trustLevel);
    return withRateLimitHeaders(response, result);
  })();
}
