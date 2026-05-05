import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { TablesRow, Json } from "@/lib/supabase/database.types";
import { insertData } from "@/lib/supabase/typed-client";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

type WorkflowRow = TablesRow<"workflows">;

export async function POST(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "admin");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let userId: string | undefined;
    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    let body: {
      name?: string;
      description?: string;
      category?: string;
      steps?: unknown[];
      connections?: unknown[];
      userId?: string;
    };

    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    if (!body.name) return NextResponse.json({ error: "缺少工作流名称" }, { status: 400 });

    if (isApiKeyAuth) {
      supabase = createAdminClient();
      userId = body.userId;
    } else {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });
      userId = user.id;
    }

    const insertPayload = {
      name: body.name,
      description: body.description ?? "",
      steps: (body.steps ?? []) as Json,
      connections: (body.connections ?? []) as Json,
      category: body.category ?? "general",
      is_template: false,
      created_by: userId,
    };

    const { data, error } = await supabase
      .from("workflows")
      .insert(insertData("workflows", insertPayload))
      .select()
      .single();

    if (error) return NextResponse.json({ error: "创建工作流失败" }, { status: 500 });

    return NextResponse.json({ workflow: data as WorkflowRow }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const apiKeyResult = authenticateApiKey(request, "readonly");
    const isApiKeyAuth = apiKeyResult.authenticated;

    let supabase: Awaited<ReturnType<typeof createClient>> | ReturnType<typeof createAdminClient>;

    if (isApiKeyAuth) {
      supabase = createAdminClient();
    } else {
      supabase = await createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });
    }

    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category");

    let query = supabase
      .from("workflows")
      .select("id, name, description, steps, connections, category, is_template, created_by, created_at, updated_at")
      .order("updated_at", { ascending: false });

    if (category) query = query.eq("category", category);

    if (!isApiKeyAuth) {
      const { data: { user } } = await supabase.auth.getUser();
      if (user) query = query.eq("created_by", user.id);
    }

    const { data, error } = await query;

    if (error) return NextResponse.json({ error: "查询工作流失败" }, { status: 500 });

    return NextResponse.json({ workflows: (data ?? []) as WorkflowRow[] });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
