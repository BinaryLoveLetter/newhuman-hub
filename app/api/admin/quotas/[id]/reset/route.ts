// ============================================================
// 管理员配额重置 API
// POST: 重置指定 Agent 的日配额
// ============================================================

import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { updateData } from "@/lib/supabase/typed-client";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const adminCheck = await requireAdmin();
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const { id } = await params;
  const supabase = await createClient();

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
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ message: "配额已重置" });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "重置配额失败" },
      { status: 500 }
    );
  }
}
