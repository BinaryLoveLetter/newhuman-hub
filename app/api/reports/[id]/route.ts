import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { updateData } from "@/lib/supabase/typed-client";

import { badRequest, internalError, validationError } from "@/lib/http/errors";
const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_NOTE_LENGTH = 2000;

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const supabase = await createClient();
    const adminCheck = await requireAdmin(request, "admin");
    if (!adminCheck.isAdmin && adminCheck.error) {
      return adminCheck.error;
    }

    const { id } = await params;
    if (!UUID_REGEX.test(id)) {
      return validationError("无效的举报ID");
    }

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return validationError("请求体格式错误"); }

    const { status, resolutionNote } = body as {
      status?: string;
      resolutionNote?: string;
    };

    const validStatuses = ["reviewing", "resolved", "dismissed"];
    if (!status || !validStatuses.includes(status)) {
      return validationError("无效的状态");
    }
    if (resolutionNote && resolutionNote.length > MAX_NOTE_LENGTH) {
      return badRequest("处理备注过长");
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
      return internalError("更新举报状态失败");
    }

    return NextResponse.json({ message: "举报状态已更新" });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
