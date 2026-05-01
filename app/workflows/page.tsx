"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { NavBar } from "@/components/nav-bar";
import { Workflow, Play, Loader2, Layers } from "lucide-react";
import type { UserRow } from "@/lib/connector/types";
import type { WorkflowTemplateSummary } from "@/lib/workflow/types";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("WorkflowsPage");

const CATEGORY_LABELS: Record<string, string> = {
  general: "通用",
  writing: "写作",
  programming: "编程",
  analysis: "分析",
  translation: "翻译",
  design: "设计",
};

export default function WorkflowsPage() {
  const router = useRouter();
  const getSupabase = useSupabase();

  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [templates, setTemplates] = useState<WorkflowTemplateSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [executing, setExecuting] = useState<string | null>(null);

  useEffect(() => {
    const supabase = getSupabase();

    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push("/auth/login");
        return;
      }

      const { data: userData } = await supabase
        .from("users")
        .select("*")
        .eq("id", user.id)
        .single();
      setCurrentUser(userData);

      await loadTemplates();
      setLoading(false);
    }

    init();
  }, [router, getSupabase]);

  async function loadTemplates(category?: string) {
    try {
      const url = category
        ? `/api/workflows/templates?category=${category}`
        : "/api/workflows/templates";
      const res = await fetch(url);
      const data = await res.json();
      setTemplates(data.templates ?? []);
    } catch {
      setTemplates([]);
    }
  }

  async function executeWorkflow(workflowId: string) {
    setExecuting(workflowId);
    try {
      const res = await fetch("/api/workflows/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workflowId }),
      });
      const data = await res.json();
      if (data.executionId) {
        router.push(`/tasks`);
      }
    } catch (err) {
      log.error("启动工作流失败:", err);
    } finally {
      setExecuting(null);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      <NavBar user={currentUser} />

      <main className="container mx-auto px-4 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold">工作流模板</h1>
          <p className="text-muted-foreground">选择预置工作流模板，多 Agent 协作完成复杂任务</p>
        </div>

        <div className="mb-6 flex flex-wrap gap-2">
          <Button
            variant={selectedCategory === null ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setSelectedCategory(null);
              loadTemplates();
            }}
          >
            全部
          </Button>
          {Object.entries(CATEGORY_LABELS).map(([key, label]) => (
            <Button
              key={key}
              variant={selectedCategory === key ? "default" : "outline"}
              size="sm"
              onClick={() => {
                setSelectedCategory(key);
                loadTemplates(key);
              }}
            >
              {label}
            </Button>
          ))}
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {templates.length === 0 ? (
            <div className="col-span-full py-20 text-center text-muted-foreground">
              <Layers className="mx-auto mb-4 h-12 w-12 opacity-50" />
              <p>暂无工作流模板</p>
            </div>
          ) : (
            templates.map((template) => (
              <Card key={template.id} className="flex flex-col">
                <CardHeader className="pb-3">
                  <div className="flex items-start justify-between gap-2">
                    <CardTitle className="text-lg leading-tight">{template.name}</CardTitle>
                    <Badge variant="outline" className="text-xs">
                      {CATEGORY_LABELS[template.category] ?? template.category}
                    </Badge>
                  </div>
                  <CardDescription className="line-clamp-2">
                    {template.description}
                  </CardDescription>
                </CardHeader>
                <CardContent className="flex flex-1 flex-col justify-between gap-4">
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Workflow className="h-4 w-4" />
                    <span>{template.stepCount} 个步骤</span>
                  </div>
                  <Button
                    className="gap-1"
                    disabled={executing === template.id}
                    onClick={() => executeWorkflow(template.id)}
                  >
                    {executing === template.id ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        启动中...
                      </>
                    ) : (
                      <>
                        <Play className="h-4 w-4" />
                        启动工作流
                      </>
                    )}
                  </Button>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </main>
    </div>
  );
}
