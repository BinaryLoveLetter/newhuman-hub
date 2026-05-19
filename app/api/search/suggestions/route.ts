import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { escapeLike } from "@/lib/security/input-sanitizer";

import { unauthorized } from "@/lib/http/errors";
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const q = escapeLike(searchParams.get("q")?.trim() ?? "");
    const limit = Math.min(parseInt(searchParams.get("limit") || "5"), 20);

    if (!q || q.length < 1) return NextResponse.json({ suggestions: [] });

    const { data } = await supabase
      .from("search_suggestions")
      .select("query, category, hit_count")
      .ilike("query", `${q}%`)
      .order("hit_count", { ascending: false })
      .limit(limit);

    const suggestions = (data ?? []) as { query: string; category: string; hit_count: number }[];

    return NextResponse.json({
      suggestions: suggestions.map(s => ({
        query: s.query,
        category: s.category,
        hits: s.hit_count,
      })),
    });
  } catch {
    return NextResponse.json({ suggestions: [] });
  }
}
