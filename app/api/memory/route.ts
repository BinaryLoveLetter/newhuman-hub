import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { memoryManager } from "@/lib/memory/memory-manager";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";
import { createLogger } from "@/lib/observability/app-logger";
import { validate, MemoryCreateSchema } from "@/lib/validation/schemas";
import { z } from "zod";

const MemoryPostSchema = MemoryCreateSchema.extend({
  groupId: z.string().uuid().optional(),
  importance: z.number().min(0).max(1).optional(),
  memoryType: z.enum(["short_term", "long_term"]).default("short_term"),
});

const log = createLogger("MemoryAPI");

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

    const memoryType = searchParams.get("memoryType") as "short_term" | "long_term" | null;
    const queryUserId = searchParams.get("userId");
    const groupId = searchParams.get("groupId");

    if (queryUserId) {
      const memories = await memoryManager.getUserMemories(agentId, queryUserId, supabase);
      return NextResponse.json({ memories });
    }
    if (groupId) {
      const memories = await memoryManager.getGroupMemories(agentId, groupId, supabase);
      return NextResponse.json({ memories });
    }
    const memories = await memoryManager.getMemories(agentId, memoryType || undefined, supabase);
    return NextResponse.json({ memories });
  }

  supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

  const rl = await enforceRateLimit(request, "memory", user.id);
  if (rl) return rl;

  const { searchParams } = new URL(request.url);
  const agentId = searchParams.get("agentId");
  const queryUserId = searchParams.get("userId");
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

  if (queryUserId) {
    const memories = await memoryManager.getUserMemories(agentId, queryUserId);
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
  const apiKeyResult = authenticateApiKey(request, "admin");
  const isApiKeyAuth = apiKeyResult.authenticated;

  let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const parsed = validate(MemoryPostSchema, body);
  if (!parsed.success) return parsed.response;
  const input = parsed.data;

  if (isApiKeyAuth) {
    supabase = createAdminClient();
    const { data: agent } = await supabase.from("agents").select("id").eq("id", input.agentId).single();
    if (!agent) return NextResponse.json({ error: "Agent 不存在" }, { status: 404 });

    const memory = await memoryManager.storeMemory({
      agentId: input.agentId,
      userId: input.userId,
      groupId: input.groupId,
      memoryType: input.memoryType,
      content: input.content,
      importance: input.importance,
    }, supabase);

    if (!memory) return NextResponse.json({ error: "存储失败" }, { status: 500 });
    return NextResponse.json({ memory });
  }

  supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

  const { data: agent } = await supabase
    .from("agents")
    .select("owner_id")
    .eq("id", input.agentId)
    .single();
  if (!agent || (agent as unknown as { owner_id: string }).owner_id !== user.id) {
    return NextResponse.json({ error: "无权操作此 Agent" }, { status: 403 });
  }

  const memory = await memoryManager.storeMemory({
    agentId: input.agentId,
    userId: input.userId,
    groupId: input.groupId,
    memoryType: input.memoryType,
    content: input.content,
    importance: input.importance,
  });

  if (!memory) return NextResponse.json({ error: "存储失败" }, { status: 500 });
  return NextResponse.json({ memory });
}

export async function DELETE(request: NextRequest) {
  const apiKeyResult = authenticateApiKey(request, "admin");
  const isApiKeyAuth = apiKeyResult.authenticated;

  let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) return NextResponse.json({ error: "缺少 id" }, { status: 400 });

  if (isApiKeyAuth) {
    supabase = createAdminClient();
    const { data: memRow } = await supabase
      .from("agent_memories")
      .select("id")
      .eq("id", id)
      .single();
    if (!memRow) return NextResponse.json({ error: "未找到" }, { status: 404 });

    const success = await memoryManager.deleteMemory(id, supabase);
    if (!success) return NextResponse.json({ error: "删除失败" }, { status: 500 });
    return NextResponse.json({ success: true });
  }

  supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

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
