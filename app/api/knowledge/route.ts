import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { memoryManager } from "@/lib/memory/memory-manager";
import { addReputationPoints } from "@/lib/reputation/engine";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

export async function GET(request: NextRequest) {
  const apiKeyResult = authenticateApiKey(request, "readonly");
  const isApiKeyAuth = apiKeyResult.authenticated;

  let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

  if (isApiKeyAuth) {
    supabase = createAdminClient();
    const { searchParams } = new URL(request.url);
    const agentId = searchParams.get("agentId");
    if (!agentId) return NextResponse.json({ error: "缺少 agentId" }, { status: 400 });

    const { data: agent } = await supabase.from("agents").select("id").eq("id", agentId).single();
    if (!agent) return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });

    const knowledgeList = await memoryManager.getKnowledgeList(agentId, supabase);
    return NextResponse.json({ knowledge: knowledgeList });
  }

  supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const agentId = searchParams.get("agentId");
  if (!agentId) return NextResponse.json({ error: "缺少 agentId" }, { status: 400 });

  const { data: agent } = await supabase
    .from("agents")
    .select("owner_id")
    .eq("id", agentId)
    .single();
  if (!agent || (agent as unknown as { owner_id: string }).owner_id !== user.id) {
    return NextResponse.json({ error: "无权查看此 Agent 的知识库" }, { status: 403 });
  }

  const knowledgeList = await memoryManager.getKnowledgeList(agentId);
  return NextResponse.json({ knowledge: knowledgeList });
}

export async function POST(request: NextRequest) {
  const apiKeyResult = authenticateApiKey(request, "admin");
  const isApiKeyAuth = apiKeyResult.authenticated;

  let userId: string | undefined;
  let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

  let body: {
    agentId?: string;
    title?: string;
    sourceType?: "text" | "file" | "url";
    content?: string;
    sourceUrl?: string;
    filePath?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  if (!body.agentId || !body.title || !body.sourceType || !body.content) {
    return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
  }

  if (isApiKeyAuth) {
    supabase = createAdminClient();
    const { data: agent } = await supabase.from("agents").select("id").eq("id", body.agentId).single();
    if (!agent) return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });

    const knowledge = await memoryManager.storeKnowledge({
      agentId: body.agentId,
      title: body.title,
      sourceType: body.sourceType,
      content: body.content,
      sourceUrl: body.sourceUrl,
      filePath: body.filePath,
    }, supabase);

    if (!knowledge) return NextResponse.json({ error: "存储失败" }, { status: 500 });
    return NextResponse.json({ knowledge });
  }

  supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });
  userId = user.id;

  const { data: agent } = await supabase
    .from("agents")
    .select("owner_id")
    .eq("id", body.agentId)
    .single();
  if (!agent || (agent as unknown as { owner_id: string }).owner_id !== userId) {
    return NextResponse.json({ error: "无权操作此 Agent" }, { status: 403 });
  }

  const knowledge = await memoryManager.storeKnowledge({
    agentId: body.agentId,
    title: body.title,
    sourceType: body.sourceType,
    content: body.content,
    sourceUrl: body.sourceUrl,
    filePath: body.filePath,
  });

  if (!knowledge) return NextResponse.json({ error: "存储失败" }, { status: 500 });

  if (userId) {
    addReputationPoints(userId, "knowledge_contributed", body.agentId, "knowledge").catch(() => {});
  }

  return NextResponse.json({ knowledge });
}
