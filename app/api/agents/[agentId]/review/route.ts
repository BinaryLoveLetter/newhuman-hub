import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { agentReviewEngine } from "@/lib/review";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import type { AgentRow } from "@/lib/connector/types";

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ agentId: string }> }
) {
  try {
    const { agentId } = await params;

    const apiKeyResult = authenticateApiKey(request, "admin");
    const isApiKeyAuth = apiKeyResult.authenticated;

    if (isApiKeyAuth) {
      const report = await agentReviewEngine.review(agentId, {
        saveToDb: true,
      });
      return NextResponse.json({ review: report });
    }

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    const rl = await enforceRateLimit(request, "review", user.id);
    if (rl) return rl;

    const { data: agentData } = await supabase
      .from("agents")
      .select("owner_id")
      .eq("id", agentId)
      .single();

    const agent = agentData as unknown as AgentRow | null;

    if (!agent || agent.owner_id !== user.id) {
      return NextResponse.json({ error: "无权审查此 Agent" }, { status: 403 });
    }

    const report = await agentReviewEngine.review(agentId, {
      saveToDb: true,
      reviewerId: user.id,
    });

    return NextResponse.json({ review: report });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error ? err.message : "服务器内部错误",
      },
      { status: err instanceof Error && err.message.includes("不存在") ? 404 : 500 }
    );
  }
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ agentId: string }> }
) {
  try {
    const { agentId } = await params;

    const apiKeyHeader = request.headers.get("x-hub-api-key");
    let supabase: Awaited<ReturnType<typeof import("@/lib/supabase/server").createClient>> | ReturnType<typeof import("@/lib/supabase/admin").createAdminClient>;

    if (apiKeyHeader) {
      const apiKeyResult = authenticateApiKey(request, "readonly");
      if (!apiKeyResult.authenticated) {
        return apiKeyResult.error!;
      }
      const { createAdminClient } = await import("@/lib/supabase/admin");
      supabase = createAdminClient();
    } else {
      supabase = await createClient();
    }

    const { data: reviews, error } = await supabase
      .from("agent_reviews")
      .select("*")
      .eq("agent_id", agentId)
      .order("created_at", { ascending: false })
      .limit(5);

    if (error) {
      return NextResponse.json({ error: "查询失败" }, { status: 500 });
    }

    const latest = reviews?.[0] ?? null;
    const previous = reviews?.slice(1) ?? [];

    return NextResponse.json({ review: latest, previous, total: reviews?.length ?? 0 });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
