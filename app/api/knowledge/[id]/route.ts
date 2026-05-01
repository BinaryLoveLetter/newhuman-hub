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
  const success = await memoryManager.deleteKnowledge(id);
  if (!success) return NextResponse.json({ error: "删除失败" }, { status: 500 });

  return NextResponse.json({ success: true });
}
