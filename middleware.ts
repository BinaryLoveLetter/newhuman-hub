import { type NextRequest } from "next/server";
import { updateSession } from "@/lib/supabase/middleware";
import { checkRateLimit } from "@/lib/rate-limit/limiter";
import { rateLimitResponse } from "@/lib/rate-limit/headers";

function ensureRequestId(request: NextRequest): string {
  const existing = request.headers.get("x-request-id");
  if (existing) return existing;
  const generated = crypto.randomUUID();
  // Mutate the incoming headers so downstream route handlers see it via
  // `request.headers.get("x-request-id")`.
  request.headers.set("x-request-id", generated);
  return generated;
}

export async function middleware(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith("/api/")) {
    const traceId = ensureRequestId(request);

    const ip =
      request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ??
      request.headers.get("x-real-ip") ??
      "unknown";

    const result = await checkRateLimit("global", ip, true);
    if (!result.success) {
      const resp = rateLimitResponse(result);
      resp.headers.set("X-Trace-Id", traceId);
      return resp;
    }

    const sessionResponse = await updateSession(request);

    if (sessionResponse.headers) {
      sessionResponse.headers.set(
        "X-RateLimit-Limit",
        String(result.limit)
      );
      sessionResponse.headers.set(
        "X-RateLimit-Remaining",
        String(result.remaining)
      );
      sessionResponse.headers.set(
        "X-RateLimit-Reset",
        String(result.reset)
      );
      sessionResponse.headers.set("X-Trace-Id", traceId);
    }

    return sessionResponse;
  }

  return await updateSession(request);
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)",
  ],
};
