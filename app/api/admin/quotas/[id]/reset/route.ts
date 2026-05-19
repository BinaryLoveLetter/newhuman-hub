// ============================================================
// 管理员配额重置 API
// POST: 重置指定 Agent 的日配额
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { updateData } from "@/lib/supabase/typed-client";
import { getSupabaseClient } from "@/lib/supabase/client-helper";

import { internalError } from "@/lib/http/errors";
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const adminCheck = await requireAdmin(request, "admin");
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const { id } = await params;
  const supabase = await getSupabaseClient(adminCheck);

  try {
    const { error } = await supabase
      .from("agent_quotas")
      .update(updateData("agent_quotas", {
        daily_token_used: 0,
        daily_request_used: 0,
        reset_at: new Date().toISOString(),
      }))
      .eq("agent_id", id);

    if (error) {
      return internalError("重置配额失败");
    }

    return NextResponse.json({ message: "配额已重置" });
  } catch {
    return NextResponse.json(
      { error: "重置配额失败" },
      { status: 500 }
    );
  }
}
