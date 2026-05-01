import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { memoryManager } from "@/lib/memory/memory-manager";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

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

  const [memoryResults, knowledgeResults] = await Promise.all([
    memoryManager.searchMemoriesFts(body.agentId, body.query, body.userId, body.groupId),
    memoryManager.retrieveKnowledge(body.agentId, body.query),
  ]);

  return NextResponse.json({
    memories: memoryResults,
    knowledge: knowledgeResults,
  });
}
