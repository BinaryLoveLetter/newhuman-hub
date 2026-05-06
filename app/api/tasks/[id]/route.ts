import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

  const { id } = await params;

  const { data: task } = await supabase
    .from("tasks")
    .select("id, creator_id, status")
    .eq("id", id)
    .single();

  if (!task) return NextResponse.json({ error: "任务不存在" }, { status: 404 });

  const { data: userData } = await supabase
    .from("users")
    .select("role")
    .eq("id", user.id)
    .single();

  const isAdmin = (userData as { role: string } | null)?.role === "admin";
  const isCreator = (task as { creator_id: string }).creator_id === user.id;

  if (!isAdmin && !isCreator) {
    return NextResponse.json({ error: "无权删除此任务" }, { status: 403 });
  }

  if (!isAdmin && (task as { status: string }).status !== "open") {
    return NextResponse.json({ error: "只能删除开放中的任务" }, { status: 400 });
  }

  const { error } = await supabase.from("tasks").delete().eq("id", id);

  if (error) return NextResponse.json({ error: "删除失败" }, { status: 500 });

  return NextResponse.json({ success: true });
}
