import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { updateData, insertData } from "@/lib/supabase/typed-client";

export async function GET(request: NextRequest, { params }: { params: Promise<{ groupId: string }> }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const { groupId } = await params;

    const { data: membership } = await supabase
      .from("group_members")
      .select("user_id")
      .eq("group_id", groupId)
      .eq("user_id", user.id)
      .single();

    if (!membership) return NextResponse.json({ error: "无权访问此群组" }, { status: 403 });

    const { data: group, error } = await supabase
      .from("groups")
      .select("*, tags:group_tags(tag), members:group_members(*, user:users(id, display_name, avatar_url))")
      .eq("id", groupId)
      .single();

    if (error || !group) return NextResponse.json({ error: "群组不存在" }, { status: 404 });
    return NextResponse.json({ group });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ groupId: string }> }) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const { groupId } = await params;
    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { data: membership } = await supabase
      .from("group_members")
      .select("role")
      .eq("group_id", groupId)
      .eq("user_id", user.id)
      .single();

    if (!membership || (membership as { role: string }).role !== "owner") {
      return NextResponse.json({ error: "只有群主可以修改设置" }, { status: 403 });
    }

    const updates: Record<string, unknown> = {};
    if (body.name !== undefined) updates.name = body.name;
    if (body.description !== undefined) updates.description = body.description;
    if (body.announcement !== undefined) updates.announcement = body.announcement;
    if (body.category !== undefined) updates.category = body.category;
    if (body.maxMembers !== undefined) updates.max_members = body.maxMembers;
    if (body.isPublic !== undefined) updates.is_public = body.isPublic;

    if (Object.keys(updates).length === 0) return NextResponse.json({ error: "没有需要更新的字段" }, { status: 400 });

    const { error } = await supabase
      .from("groups")
      .update(updateData("groups", updates as Record<string, never>))
      .eq("id", groupId);

    if (error) return NextResponse.json({ error: "更新失败" }, { status: 500 });

    if (Array.isArray(body.tags)) {
      await supabase.from("group_tags").delete().eq("group_id", groupId);
      const tagInserts = (body.tags as string[]).map(tag => insertData("group_tags", { group_id: groupId, tag }));
      if (tagInserts.length > 0) await supabase.from("group_tags").insert(tagInserts);
    }

    return NextResponse.json({ message: "已更新" });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
