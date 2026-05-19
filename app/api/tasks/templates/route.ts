import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { insertData } from "@/lib/supabase/typed-client";

import { badRequest, internalError, unauthorized } from "@/lib/http/errors";
export async function GET(_request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const { data } = await supabase
      .from("tasks")
      .select("*")
      .eq("is_template", true)
      .order("created_at", { ascending: false });

    return NextResponse.json({ templates: data ?? [] });
  } catch {
    return NextResponse.json({ error: "获取模板失败" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const { title, description, budget, category, priority } = await request.json();
    if (!title) return badRequest("缺少标题");

    const { data, error } = await supabase
      .from("tasks")
      .insert(insertData("tasks", {
        title,
        description: description ?? "",
        budget: budget ?? 0,
        category: category ?? "general",
        creator_id: user.id,
        status: "open",
        priority: priority ?? "normal",
        is_template: true,
      } as never))
      .select()
      .single();

    if (error) return internalError("创建模板失败");

    return NextResponse.json({ success: true, template: data });
  } catch {
    return NextResponse.json({ error: "创建模板失败" }, { status: 500 });
  }
}

export async function DELETE(_request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const { searchParams } = new URL(_request.url);
    const id = searchParams.get("id");
    if (!id) return badRequest("缺少模板ID");

    const { error } = await supabase.from("tasks").delete().eq("id", id).eq("creator_id", user.id).eq("is_template", true);
    if (error) return internalError("删除模板失败");

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json({ error: "删除模板失败" }, { status: 500 });
  }
}
