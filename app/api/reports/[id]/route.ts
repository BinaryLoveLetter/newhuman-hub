import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { updateData } from "@/lib/supabase/typed-client";

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_NOTE_LENGTH = 2000;

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const adminCheck = await requireAdmin();
    if (!adminCheck.isAdmin) {
      return NextResponse.json({ error: "需要管理员权限" }, { status: 403 });
    }

    const { id } = await params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "无效的举报ID" }, { status: 400 });
    }

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { status, resolutionNote } = body as {
      status?: string;
      resolutionNote?: string;
    };

    const validStatuses = ["reviewing", "resolved", "dismissed"];
    if (!status || !validStatuses.includes(status)) {
      return NextResponse.json({ error: "无效的状态" }, { status: 400 });
    }
    if (resolutionNote && resolutionNote.length > MAX_NOTE_LENGTH) {
      return NextResponse.json({ error: "处理备注过长" }, { status: 400 });
    }

    const { error } = await supabase
      .from("reports")
      .update(updateData("reports", {
        status,
        resolved_by: adminCheck.userId,
        resolution_note: (resolutionNote ?? "").slice(0, MAX_NOTE_LENGTH),
      }))
      .eq("id", id);

    if (error) {
      return NextResponse.json({ error: "更新举报状态失败" }, { status: 500 });
    }

    return NextResponse.json({ message: "举报状态已更新" });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
