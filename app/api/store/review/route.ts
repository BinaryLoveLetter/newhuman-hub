// ============================================================
// Agent Store 审核 API —— 管理员审核 Agent 上架申请
// GET: 获取待审核列表
// PUT: 审核通过/拒绝
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import type { TablesUpdate } from "@/lib/supabase/database.types";
import { updateData } from "@/lib/supabase/typed-client";
import { notifyAgentApproved, notifyAgentRejected } from "@/lib/notification/send";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("StoreReviewAPI");

export async function GET(request: NextRequest) {
  const adminCheck = await requireAdmin();
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const supabase = await createClient();

  const { searchParams } = new URL(request.url);
  const status = searchParams.get("status") || "pending";

  try {
    const { data, error } = await supabase
      .from("agent_quotas")
      .select("*, agents(*)")
      .eq("review_status", status)
      .order("reset_at", { ascending: true });

    if (error) {
      return NextResponse.json({ error: "查询失败" }, { status: 500 });
    }

    return NextResponse.json({ reviews: data, total: data?.length || 0 });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "查询失败" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  const adminCheck = await requireAdmin();
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const supabase = await createClient();

  let body: {
    agentId?: string;
    action?: "approve" | "reject";
    reason?: string;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  const { agentId, action, reason } = body;

  if (!agentId || !action) {
    return NextResponse.json({ error: "缺少 agentId 或 action" }, { status: 400 });
  }

  if (!["approve", "reject"].includes(action)) {
    return NextResponse.json({ error: "action 必须为 approve 或 reject" }, { status: 400 });
  }

  try {
    const newStatus = action === "approve" ? "approved" : "rejected";
    const updatePayload: TablesUpdate<"agent_quotas"> = {
      review_status: newStatus,
    };

    if (action === "approve") {
      updatePayload.is_listed = true;
    }

    const { error } = await supabase
      .from("agent_quotas")
      .update(updateData("agent_quotas", updatePayload))
      .eq("agent_id", agentId);

    if (error) {
      return NextResponse.json({ error: "审核操作失败" }, { status: 500 });
    }

    const { data: agentData } = await supabase
      .from("agents")
      .select("owner_id, name")
      .eq("id", agentId)
      .single();

    if (agentData) {
      const agent = agentData as { owner_id: string; name: string };
      if (action === "approve") {
        notifyAgentApproved(agent.owner_id, agent.name, agentId)
          .catch(e => log.warn("通知发送失败", { error: e instanceof Error ? e.message : String(e) }));
      } else {
        notifyAgentRejected(agent.owner_id, agent.name, agentId)
          .catch(e => log.warn("通知发送失败", { error: e instanceof Error ? e.message : String(e) }));
      }
    }

    return NextResponse.json({
      success: true,
      message: action === "approve" ? "Agent 已通过审核" : "Agent 已被拒绝",
      agentId,
      reason: reason || undefined,
    });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "审核失败" },
      { status: 500 }
    );
  }
}
