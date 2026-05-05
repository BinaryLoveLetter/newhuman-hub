import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { workflowEngine } from "@/lib/workflow/engine";
import type { WorkflowTemplateSummary } from "@/lib/workflow/types";
import { authenticateApiKey } from "@/lib/middleware/api-key-auth";

export async function GET(request: NextRequest) {
  const apiKeyResult = authenticateApiKey(request, "readonly");
  const isApiKeyAuth = apiKeyResult.authenticated;

  if (!isApiKeyAuth) {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });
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
  } catch {
    return NextResponse.json({ error: "获取模板失败" }, { status: 500 });
  }
}
