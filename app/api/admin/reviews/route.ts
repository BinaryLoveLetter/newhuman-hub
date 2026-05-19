import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

import { internalError } from "@/lib/http/errors";
export async function GET(request: NextRequest) {
  const apiKeyResult = authenticateApiKey(request, "readonly");
  const isApiKeyAuth = apiKeyResult.authenticated;

  let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

  if (isApiKeyAuth) {
    supabase = createAdminClient();
  } else {
    const adminCheck = await requireAdmin(request, "readonly");
    if (!adminCheck.isAdmin && adminCheck.error) return adminCheck.error;
    supabase = await createClient();
  }

  const { searchParams } = new URL(request.url);
  const agentId = searchParams.get("agentId");
  const passed = searchParams.get("passed");
  const page = parseInt(searchParams.get("page") || "1", 10);
  const limit = Math.min(parseInt(searchParams.get("limit") || "20", 10), 100);
  const offset = (page - 1) * limit;

  try {
    let query = supabase
      .from("agent_reviews")
      .select("*, agents(name, description, agent_type, owner_id)", { count: "exact" })
      .order("created_at", { ascending: false });

    if (agentId) query = query.eq("agent_id", agentId);
    if (passed === "true") query = query.eq("passed", true);
    if (passed === "false") query = query.eq("passed", false);

    const { data, error, count } = await query.range(offset, offset + limit - 1);

    if (error) return internalError("查询失败");

    return NextResponse.json({
      reviews: data ?? [],
      total: count ?? 0,
      page,
      limit,
    });
  } catch {
    return NextResponse.json({ error: "查询失败" }, { status: 500 });
  }
}
