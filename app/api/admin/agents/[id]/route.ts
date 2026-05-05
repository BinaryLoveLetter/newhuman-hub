import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { apiError } from "@/lib/middleware/api-key-auth";
import { updateData } from "@/lib/supabase/typed-client";
import { getSupabaseClient } from "@/lib/supabase/client-helper";

interface PatchAgentBody {
  name?: string;
  agentType?: string;
  description?: string;
  status?: string;
  isPublic?: boolean;
  greeting?: string;
  tags?: string[];
  behavior?: {
    personality?: {
      proactiveness?: number;
      chattiness?: number;
      expertise?: string[];
      responseStyle?: string;
    };
  };
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const adminCheck = await requireAdmin(request, "admin");
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const { id } = await params;
  if (!id) {
    return apiError("VALIDATION_ERROR", "缺少 Agent ID", 400);
  }

  const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(id)) {
    return apiError("VALIDATION_ERROR", "Agent ID 格式无效（需要 UUID）", 400);
  }

  let body: PatchAgentBody;
  try {
    body = await request.json();
  } catch {
    return apiError("VALIDATION_ERROR", "请求体格式错误", 400);
  }

  const supabase = await getSupabaseClient(adminCheck);

  const { data: existing, error: findError } = await supabase
    .from("agents")
    .select("id, config")
    .eq("id", id)
    .maybeSingle();

  if (findError) {
    return apiError("NOT_FOUND", `Agent ${id} 不存在`, 404);
  }

  if (!existing) {
    return apiError("NOT_FOUND", `Agent ${id} 不存在`, 404);
  }

  const updateFields: Record<string, unknown> = {};

  if (body.name !== undefined) updateFields.name = body.name;
  if (body.agentType !== undefined) updateFields.agent_type = body.agentType;
  if (body.description !== undefined) updateFields.description = body.description;
  if (body.status !== undefined) {
    const validStatuses = ["online", "offline", "busy", "error"];
    if (!validStatuses.includes(body.status)) {
      return apiError("VALIDATION_ERROR", `status 必须是: ${validStatuses.join(", ")}`, 400);
    }
    updateFields.status = body.status;
  }
  if (body.isPublic !== undefined) updateFields.is_public = body.isPublic;
  if (body.tags !== undefined) updateFields.tags = body.tags;
  if (body.behavior !== undefined) {
    updateFields.behavior = { personality: body.behavior.personality };
  }

  if (body.greeting !== undefined) {
    const currentConfig = (existing as { config?: Record<string, unknown> }).config ?? {};
    updateFields.config = { ...currentConfig, greeting: body.greeting };
  }

  if (Object.keys(updateFields).length === 0) {
    return apiError("VALIDATION_ERROR", "没有需要更新的字段", 400);
  }

  const { data, error } = await supabase
    .from("agents")
    .update(updateData("agents", updateFields))
    .eq("id", id)
    .select("id, name, status, agent_type, description, is_public, tags, behavior, config")
    .single();

  if (error) {
    return apiError("DATABASE_ERROR", `更新失败: ${error.message}`, 500);
  }

  return NextResponse.json({
    agent: {
      id: (data as unknown as { id: string }).id,
      name: (data as unknown as { name: string }).name,
      status: (data as unknown as { status: string }).status,
      agentType: (data as unknown as { agent_type: string }).agent_type,
      description: (data as unknown as { description: string }).description,
      isPublic: (data as unknown as { is_public: boolean }).is_public,
      tags: (data as unknown as { tags: string[] }).tags,
      behavior: (data as unknown as { behavior: unknown }).behavior,
      greeting: ((data as unknown as { config?: { greeting?: string } }).config?.greeting) ?? "",
    },
  });
}
