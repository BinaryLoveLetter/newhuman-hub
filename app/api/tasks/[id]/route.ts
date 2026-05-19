import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

import { badRequest, forbidden, internalError, notFound, unauthorized } from "@/lib/http/errors";
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return unauthorized();

  const { id } = await params;

  const { data: task } = await supabase
    .from("tasks")
    .select("id, creator_id, status")
    .eq("id", id)
    .single();

  if (!task) return notFound("任务不存在");

  const { data: userData } = await supabase
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  const isAdmin = (userData as { role: string } | null)?.role === "admin";
  const isCreator = (task as { creator_id: string }).creator_id === user.id;

  if (!isAdmin && !isCreator) {
    return forbidden("无权删除此任务");
  }

  if (!isAdmin && (task as { status: string }).status !== "open") {
    return badRequest("只能删除开放中的任务");
  }

  const { error } = await supabase.from("tasks").delete().eq("id", id);

  if (error) return internalError("删除失败");

  return NextResponse.json({ success: true });
}
