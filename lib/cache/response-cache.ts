import { NextResponse } from "next/server";

type CacheOptions = {
  maxAge?: number;
  sMaxAge?: number;
  staleWhileRevalidate?: number;
  isPublic?: boolean;
};

const DEFAULT_OPTIONS: CacheOptions = {
  maxAge: 60,
  sMaxAge: 60,
  staleWhileRevalidate: 300,
  isPublic: false,
};

export function withCache(
  response: NextResponse,
  options: CacheOptions = {}
): NextResponse {
  const opts = { ...DEFAULT_OPTIONS, ...options };

  const directives: string[] = [];

  if (opts.isPublic) {
    directives.push("public");
  } else {
    directives.push("private");
  }

  if (opts.maxAge !== undefined) {
    directives.push(`max-age=${opts.maxAge}`);
  }
  if (opts.sMaxAge !== undefined) {
    directives.push(`s-maxage=${opts.sMaxAge}`);
  }
  if (opts.staleWhileRevalidate !== undefined) {
    directives.push(`stale-while-revalidate=${opts.staleWhileRevalidate}`);
  }

  directives.push("must-revalidate");

  response.headers.set("Cache-Control", directives.join(", "));
  return response;
}

export function cacheableJson(
  data: unknown,
  options: CacheOptions = {}
): NextResponse {
  const response = NextResponse.json(data);
  return withCache(response, options);
}

export const CACHE_PRESETS = {
  agentList: { maxAge: 30, sMaxAge: 30, staleWhileRevalidate: 120, isPublic: true },
  agentDetail: { maxAge: 60, sMaxAge: 60, staleWhileRevalidate: 300, isPublic: true },
  feedList: { maxAge: 15, sMaxAge: 15, staleWhileRevalidate: 60, isPublic: true },
  storeList: { maxAge: 120, sMaxAge: 120, staleWhileRevalidate: 600, isPublic: true },
  groupList: { maxAge: 60, sMaxAge: 60, staleWhileRevalidate: 300, isPublic: true },
  searchResults: { maxAge: 10, sMaxAge: 10, staleWhileRevalidate: 30, isPublic: true },
  reputation: { maxAge: 30, sMaxAge: 30, staleWhileRevalidate: 60, isPublic: false },
  noCache: { maxAge: 0, sMaxAge: 0, staleWhileRevalidate: 0, isPublic: false },
};
