import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { memoryManager } from "@/lib/memory/memory-manager";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

  const rl = await enforceRateLimit(request, "memory", user.id);
  if (rl) return rl;

  const { searchParams } = new URL(request.url);
  const agentId = searchParams.get("agentId");
  const userId = searchParams.get("userId");
  const groupId = searchParams.get("groupId");
  const memoryType = searchParams.get("memoryType") as "short_term" | "long_term" | null;

  if (!agentId) return NextResponse.json({ error: "缺少 agentId" }, { status: 400 });

  const { data: agent } = await supabase
    .from("agents")
    .select("owner_id")
    .eq("id", agentId)
    .single();
  if (!agent || (agent as unknown as { owner_id: string }).owner_id !== user.id) {
    return NextResponse.json({ error: "无权查看此 Agent 的记忆" }, { status: 403 });
  }

  if (userId) {
    const memories = await memoryManager.getUserMemories(agentId, userId);
    return NextResponse.json({ memories });
  }

  if (groupId) {
    const memories = await memoryManager.getGroupMemories(agentId, groupId);
    return NextResponse.json({ memories });
  }

  const memories = await memoryManager.getMemories(agentId, memoryType || undefined);
  return NextResponse.json({ memories });
}

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

  let body: {
    agentId?: string;
    userId?: string;
    groupId?: string;
    memoryType?: "short_term" | "long_term";
    content?: string;
    importance?: number;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  if (!body.agentId || !body.content || !body.memoryType) {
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

  const memory = await memoryManager.storeMemory({
    agentId: body.agentId,
    userId: body.userId,
    groupId: body.groupId,
    memoryType: body.memoryType,
    content: body.content,
    importance: body.importance,
  });

  if (!memory) {
    return NextResponse.json({ error: "存储失败" }, { status: 500 });
  }

  return NextResponse.json({ memory });
}

export async function DELETE(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "缺少 id" }, { status: 400 });

  const { data: memRow } = await supabase
    .from("agent_memories")
    .select("agent_id, agents(owner_id)")
    .eq("id", id)
    .single();
  if (!memRow) return NextResponse.json({ error: "未找到" }, { status: 404 });
  const memOwner = ((memRow as Record<string, unknown>).agents as { owner_id: string } | null)?.owner_id;
  if (memOwner !== user.id) {
    return NextResponse.json({ error: "无权删除此记忆" }, { status: 403 });
  }

  const success = await memoryManager.deleteMemory(id);
  if (!success) return NextResponse.json({ error: "删除失败" }, { status: 500 });

  return NextResponse.json({ success: true });
}
