import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { memoryManager } from "@/lib/memory/memory-manager";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

import { badRequest, forbidden, notFound, validationError } from "@/lib/http/errors";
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
    return validationError("请求体格式错误");
  }

  if (!body.agentId || !body.query) {
    return badRequest("缺少 agentId 或 query");
  }

  if (isApiKeyAuth) {
    supabase = createAdminClient();
    const { data: agent } = await supabase.from("agents").select("id").eq("id", body.agentId).single();
    if (!agent) return notFound("Agent 不存在");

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
    return forbidden("无权搜索此 Agent 的记忆");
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
