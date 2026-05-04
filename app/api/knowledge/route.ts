import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { memoryManager } from "@/lib/memory/memory-manager";
import { addReputationPoints } from "@/lib/reputation/engine";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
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
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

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

  const { data: agent } = await supabase
    .from("agents")
    .select("owner_id")
    .eq("id", body.agentId)
    .single();
  if (!agent || (agent as unknown as { owner_id: string }).owner_id !== user.id) {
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

  if (!knowledge) {
    return NextResponse.json({ error: "存储失败" }, { status: 500 });
  }

  addReputationPoints(user.id, "knowledge_contributed", body.agentId, "knowledge").catch(() => {});

  return NextResponse.json({ knowledge });
}
