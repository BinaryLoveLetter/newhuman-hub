import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { memoryManager } from "@/lib/memory/memory-manager";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

  const { id } = await params;

  const { data: knowledgeRow } = await supabase
    .from("agent_knowledge")
    .select("agent_id, agents(owner_id)")
    .eq("id", id)
    .single();
  if (!knowledgeRow) return NextResponse.json({ error: "未找到" }, { status: 404 });
  const knowledgeOwner = ((knowledgeRow as Record<string, unknown>).agents as { owner_id: string } | null)?.owner_id;
  if (knowledgeOwner !== user.id) {
    return NextResponse.json({ error: "无权查看此知识库" }, { status: 403 });
  }

  const [knowledge, chunks] = await Promise.all([
    memoryManager.getKnowledgeDetail(id),
    memoryManager.getKnowledgeChunks(id),
  ]);

  if (!knowledge) return NextResponse.json({ error: "未找到" }, { status: 404 });

  return NextResponse.json({ knowledge, chunks });
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

  const { id } = await params;

  const { data: knowledgeRow } = await supabase
    .from("agent_knowledge")
    .select("agent_id, agents(owner_id)")
    .eq("id", id)
    .single();
  if (!knowledgeRow) return NextResponse.json({ error: "未找到" }, { status: 404 });
  const knowledgeOwner = ((knowledgeRow as Record<string, unknown>).agents as { owner_id: string } | null)?.owner_id;
  if (knowledgeOwner !== user.id) {
    return NextResponse.json({ error: "无权删除此知识库" }, { status: 403 });
  }

  const success = await memoryManager.deleteKnowledge(id);
  if (!success) return NextResponse.json({ error: "删除失败" }, { status: 500 });

  return NextResponse.json({ success: true });
}
