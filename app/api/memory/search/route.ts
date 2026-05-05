import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { memoryManager } from "@/lib/memory/memory-manager";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

export async function POST(request: NextRequest) {
  const apiKeyResult = authenticateApiKey(request, "readonly");
  const isApiKeyAuth = apiKeyResult.authenticated;

  let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

  let body: {
    agentId?: string;
    query?: string;
    userId?: string;
    groupId?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  if (!body.agentId || !body.query) {
    return NextResponse.json({ error: "缺少 agentId 或 query" }, { status: 400 });
  }

  if (isApiKeyAuth) {
    supabase = createAdminClient();
    const { data: agent } = await supabase.from("agents").select("id").eq("id", body.agentId).single();
    if (!agent) return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });

    const [memoryResults, knowledgeResults] = await Promise.all([
      memoryManager.searchMemoriesFts(body.agentId, body.query, body.userId, body.groupId, supabase),
      memoryManager.retrieveKnowledge(body.agentId, body.query, supabase),
    ]);

    return NextResponse.json({
      memories: memoryResults,
      knowledge: knowledgeResults,
    });
  }

  supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

  const { data: agent } = await supabase
    .from("agents")
    .select("owner_id")
    .eq("id", body.agentId)
    .single();
  if (!agent || (agent as unknown as { owner_id: string }).owner_id !== user.id) {
    return NextResponse.json({ error: "无权搜索此 Agent 的记忆" }, { status: 403 });
  }

  const [memoryResults, knowledgeResults] = await Promise.all([
    memoryManager.searchMemoriesFts(body.agentId, body.query, body.userId, body.groupId),
    memoryManager.retrieveKnowledge(body.agentId, body.query),
  ]);

  return NextResponse.json({
    memories: memoryResults,
    knowledge: knowledgeResults,
  });
}
