// ============================================================
// 工作流模板 API —— 获取公共工作流模板列表
// GET: 返回所有公共模板，支持按分类筛选
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { workflowEngine } from "@/lib/workflow/engine";
import type { WorkflowTemplateSummary } from "@/lib/workflow/types";

export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const category = searchParams.get("category") || undefined;

  try {
    const templates = await workflowEngine.getTemplates(category);

    const summaries: WorkflowTemplateSummary[] = templates.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      category: t.category,
      stepCount: t.steps.length,
    }));

    return NextResponse.json({ templates: summaries, total: summaries.length });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "获取模板失败" },
      { status: 500 }
    );
  }
}
