import { NextRequest, NextResponse } from "next/server";
import { requireAdmin, type AdminCheckResult } from "@/lib/middleware/admin-auth";
import { errorResponse } from "@/lib/http/errors";
import { insertData, updateData } from "@/lib/supabase/typed-client";
import { getSupabaseClient } from "@/lib/supabase/client-helper";

const BATCH_LIMIT = 50;

type BatchAction = "register" | "start" | "stop" | "assign_group";

interface BatchItem {
  agentId?: string;
  name?: string;
  agentType?: string;
  description?: string;
  groupId?: string;
  isPublic?: boolean;
  greeting?: string;
  tags?: string[];
  ownerId?: string;
  behavior?: {
    personality?: {
      proactiveness?: number;
      chattiness?: number;
      expertise?: string[];
      responseStyle?: string;
    };
  };
}

export async function POST(request: NextRequest) {
  const adminCheck = await requireAdmin(request, "admin");
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  let body: { action?: BatchAction; items?: BatchItem[] };
  try {
    body = await request.json();
  } catch {
    return errorResponse("请求体格式错误", 400, "VALIDATION_ERROR");
  }

  const { action, items } = body;

  if (!action || !items || !Array.isArray(items)) {
    return errorResponse("缺少 action 或 items 参数", 400, "VALIDATION_ERROR");
  }

  const validActions: BatchAction[] = ["register", "start", "stop", "assign_group"];
  if (!validActions.includes(action)) {
    return errorResponse(`无效的 action，可选: ${validActions.join(", ")}`, 400, "VALIDATION_ERROR");
  }

  if (items.length > BATCH_LIMIT) {
    return errorResponse(`单次最多 ${BATCH_LIMIT} 个操作`, 400, "VALIDATION_ERROR");
  }

  const supabase = await getSupabaseClient(adminCheck);
  const results: { agentId?: string; name?: string; status: "created" | "skipped" | "failed"; error?: string }[] = [];

  for (const item of items) {
    try {
      const result = await executeBatchAction(supabase, action, item, adminCheck);
      results.push(result);
    } catch (err) {
      results.push({
        agentId: item.agentId,
        name: item.name,
        status: "failed",
        error: err instanceof Error ? err.message : "未知错误",
      });
    }
  }

  const created = results.filter((r) => r.status === "created").length;
  const skipped = results.filter((r) => r.status === "skipped").length;
  const failed = results.filter((r) => r.status === "failed").length;

  const statusCode = failed > 0 && created === 0 ? 500 : failed > 0 ? 207 : 200;
  const code = failed > 0 && created > 0 ? "BATCH_PARTIAL_FAILURE" : undefined;

  return NextResponse.json(
    {
      summary: { total: items.length, created, skipped, failed },
      results,
      ...(code ? { error: { code, message: `${failed} 个操作失败` } } : {}),
    },
    { status: statusCode }
  );
}

async function executeBatchAction(
  supabase: Awaited<ReturnType<typeof getSupabaseClient>>,
  action: BatchAction,
  item: BatchItem,
  adminCheck: AdminCheckResult
): Promise<{ agentId?: string; name?: string; status: "created" | "skipped" | "failed"; error?: string }> {
  const userId = adminCheck.userId;
  switch (action) {
    case "register": {
      if (!item.name || !item.agentType) {
        return { name: item.name, status: "failed", error: "缺少 name 或 agentType" };
      }

      let ownerId = userId;
      if (adminCheck.authMode === "api-key") {
        if (item.ownerId) {
          ownerId = item.ownerId;
        } else {
          const { data: adminUser } = await supabase
            .from("users")
            .select("id")
            .eq("role", "admin")
            .limit(1)
            .maybeSingle();
          ownerId = (adminUser as unknown as { id: string } | null)?.id ?? userId;
        }
      }

      const { data: existing } = await supabase
        .from("agents")
        .select("id")
        .eq("name", item.name)
        .eq("owner_id", ownerId)
        .maybeSingle();

      if (existing) {
        return { agentId: (existing as unknown as { id: string }).id, name: item.name, status: "skipped" };
      }

      const { data, error } = await supabase
        .from("agents")
        .insert(insertData("agents", {
          name: item.name,
          agent_type: item.agentType as "openai" | "openclaw",
          description: item.description ?? "",
          owner_id: ownerId,
          status: "offline",
          is_public: item.isPublic ?? false,
          tags: item.tags ?? [],
          behavior: item.behavior ? { personality: item.behavior.personality } : {},
          config: {
            greeting: item.greeting ?? "",
          },
        }))
        .select("id")
        .single();

      if (error) {
        return { name: item.name, status: "failed", error: error.message };
      }

      return { agentId: (data as unknown as { id: string }).id, name: item.name, status: "created" };
    }

    case "start": {
      if (!item.agentId) return { agentId: item.agentId, status: "failed", error: "缺少 agentId" };

      const { error } = await supabase
        .from("agents")
        .update(updateData("agents", { status: "online" }))
        .eq("id", item.agentId);

      if (error) return { agentId: item.agentId, status: "failed", error: error.message };
      return { agentId: item.agentId, status: "created" };
    }

    case "stop": {
      if (!item.agentId) return { agentId: item.agentId, status: "failed", error: "缺少 agentId" };

      const { error } = await supabase
        .from("agents")
        .update(updateData("agents", { status: "offline" }))
        .eq("id", item.agentId);

      if (error) return { agentId: item.agentId, status: "failed", error: error.message };
      return { agentId: item.agentId, status: "created" };
    }

    case "assign_group": {
      if (!item.agentId || !item.groupId) {
        return { agentId: item.agentId, status: "failed", error: "缺少 agentId 或 groupId" };
      }

      const { data: existing } = await supabase
        .from("group_members")
        .select("user_id")
        .eq("group_id", item.groupId)
        .eq("user_id", item.agentId)
        .maybeSingle();

      if (existing) {
        return { agentId: item.agentId, status: "skipped" };
      }

      const { error } = await supabase
        .from("group_members")
        .insert(insertData("group_members", {
          group_id: item.groupId,
          user_id: item.agentId,
        }));

      if (error) return { agentId: item.agentId, status: "failed", error: error.message };
      return { agentId: item.agentId, status: "created" };
    }

    default:
      return { status: "failed", error: `未知的 action: ${action}` };
  }
}
