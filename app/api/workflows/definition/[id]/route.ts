// ============================================================
// 工作流定义详情 API
// GET: 获取工作流定义
// PUT: 更新工作流定义
// DELETE: 删除工作流
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import type { TablesRow } from "@/lib/supabase/database.types";
import { updateData } from "@/lib/supabase/typed-client";

type WorkflowRow = TablesRow<"workflows">;

export async function GET(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    const { data, error } = await supabase
      .from("workflows")
      .select("id, name, description, steps, connections, category, is_template, created_by, created_at, updated_at")
      .eq("id", id)
      .single();

    if (error || !data) {
      return NextResponse.json({ error: "工作流不存在" }, { status: 404 });
    }

    const workflow = data as WorkflowRow;

    if (workflow.created_by !== user.id && !workflow.is_template) {
      return NextResponse.json({ error: "无权访问" }, { status: 403 });
    }

    return NextResponse.json({ workflow });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    const { data: existingData } = await supabase
      .from("workflows")
      .select("created_by")
      .eq("id", id)
      .single();

    if (!existingData) {
      return NextResponse.json({ error: "工作流不存在" }, { status: 404 });
    }

    const existing = existingData as Pick<WorkflowRow, "created_by">;
    if (existing.created_by !== user.id) {
      return NextResponse.json({ error: "无权修改" }, { status: 403 });
    }

    let body: {
      name?: string;
      description?: string;
      category?: string;
      steps?: unknown[];
      connections?: unknown[];
    };

    try {
      body = await request.json();
    } catch {
      return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
    }

    const updatePayload: Record<string, unknown> = { updated_at: new Date().toISOString() };
    if (body.name !== undefined) updatePayload.name = body.name;
    if (body.description !== undefined) updatePayload.description = body.description;
    if (body.category !== undefined) updatePayload.category = body.category;
    if (body.steps !== undefined) updatePayload.steps = body.steps;
    if (body.connections !== undefined) updatePayload.connections = body.connections;

    const { data, error } = await supabase
      .from("workflows")
      .update(updateData("workflows", updatePayload))
      .eq("id", id)
      .select()
      .single();

    if (error) {
      return NextResponse.json({ error: "更新工作流失败" }, { status: 500 });
    }

    return NextResponse.json({ workflow: data as WorkflowRow });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function DELETE(
  _request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await params;
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    const { data: existingData } = await supabase
      .from("workflows")
      .select("created_by, is_template")
      .eq("id", id)
      .single();

    if (!existingData) {
      return NextResponse.json({ error: "工作流不存在" }, { status: 404 });
    }

    const existing = existingData as Pick<WorkflowRow, "created_by" | "is_template">;
    if (existing.created_by !== user.id) {
      return NextResponse.json({ error: "无权删除" }, { status: 403 });
    }

    if (existing.is_template) {
      return NextResponse.json({ error: "不能删除模板" }, { status: 400 });
    }

    const { error } = await supabase
      .from("workflows")
      .delete()
      .eq("id", id);

    if (error) {
      return NextResponse.json({ error: "删除工作流失败" }, { status: 500 });
    }

    return NextResponse.json({ message: "已删除" });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
