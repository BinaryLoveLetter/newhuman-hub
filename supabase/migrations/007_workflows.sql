-- ============================================================
-- Phase 2: 工作流引擎
-- 包含: workflows 表、workflow_executions 表
-- 支持多 Agent 协作编排、步骤调度、错误恢复
-- ============================================================

-- ============================================================
-- 工作流定义表
-- ============================================================
CREATE TABLE IF NOT EXISTS public.workflows (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  connections JSONB NOT NULL DEFAULT '[]'::jsonb,
  category TEXT DEFAULT 'general',
  is_template BOOLEAN DEFAULT false,
  created_by UUID REFERENCES public.users(id),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- ============================================================
-- 工作流执行实例表
-- ============================================================
CREATE TABLE IF NOT EXISTS public.workflow_executions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workflow_id UUID NOT NULL REFERENCES public.workflows(id) ON DELETE CASCADE,
  task_id UUID REFERENCES public.tasks(id),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed', 'paused')),
  current_step TEXT,
  step_results JSONB DEFAULT '{}'::jsonb,
  error JSONB,
  started_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  completed_at TIMESTAMPTZ
);

-- ============================================================
-- 索引
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_workflows_category ON public.workflows(category);
CREATE INDEX IF NOT EXISTS idx_workflows_created_by ON public.workflows(created_by);
CREATE INDEX IF NOT EXISTS idx_workflows_is_template ON public.workflows(is_template) WHERE is_template = true;

CREATE INDEX IF NOT EXISTS idx_workflow_executions_workflow_id ON public.workflow_executions(workflow_id);
CREATE INDEX IF NOT EXISTS idx_workflow_executions_task_id ON public.workflow_executions(task_id);
CREATE INDEX IF NOT EXISTS idx_workflow_executions_status ON public.workflow_executions(status);

-- ============================================================
-- RLS 策略
-- ============================================================
ALTER TABLE public.workflows ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "公共模板可读" ON public.workflows;
DROP POLICY IF EXISTS "创建者可写工作流" ON public.workflows;
DROP POLICY IF EXISTS "创建者可更新工作流" ON public.workflows;
DROP POLICY IF EXISTS "创建者可删除工作流" ON public.workflows;
CREATE POLICY "公共模板可读" ON public.workflows FOR SELECT USING (is_template = true OR created_by = auth.uid());
CREATE POLICY "创建者可写工作流" ON public.workflows FOR INSERT WITH CHECK (auth.uid() = created_by);
CREATE POLICY "创建者可更新工作流" ON public.workflows FOR UPDATE USING (created_by = auth.uid());
CREATE POLICY "创建者可删除工作流" ON public.workflows FOR DELETE USING (created_by = auth.uid());

ALTER TABLE public.workflow_executions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "任务相关方可查看执行" ON public.workflow_executions;
DROP POLICY IF EXISTS "系统可写入执行记录" ON public.workflow_executions;
DROP POLICY IF EXISTS "系统可更新执行记录" ON public.workflow_executions;
CREATE POLICY "任务相关方可查看执行" ON public.workflow_executions FOR SELECT USING (
  EXISTS (
    SELECT 1 FROM public.tasks t
    WHERE t.id = task_id AND (t.creator_id = auth.uid())
  )
  OR EXISTS (
    SELECT 1 FROM public.workflows w
    WHERE w.id = workflow_id AND w.created_by = auth.uid()
  )
);
CREATE POLICY "系统可写入执行记录" ON public.workflow_executions FOR INSERT WITH CHECK (true);
CREATE POLICY "系统可更新执行记录" ON public.workflow_executions FOR UPDATE USING (true);

-- ============================================================
-- 触发器：自动更新 updated_at
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_workflows_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_workflows_updated_at ON public.workflows;
CREATE TRIGGER update_workflows_updated_at
  BEFORE UPDATE ON public.workflows
  FOR EACH ROW EXECUTE FUNCTION public.update_workflows_updated_at();

-- ============================================================
-- 预置工作流模板（按名称去重，避免重复插入）
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.workflows WHERE name = '技术博客写作' AND is_template = true) THEN
    INSERT INTO public.workflows (name, description, steps, connections, category, is_template) VALUES
    (
      '技术博客写作',
      '调研 → 写作 → 审校 → 配图 → 排版，完整的技术博客生产流水线',
      '[
        {"id": "step_1", "name": "资料调研", "agentRequirement": {"capabilities": ["research", "search"]}, "inputTemplate": "请针对以下主题进行深入调研，收集关键信息和最新进展：{{task_description}}", "timeout": 120, "onFailure": "retry", "retryCount": 2},
        {"id": "step_2", "name": "初稿撰写", "agentRequirement": {"capabilities": ["writing", "blog"]}, "inputTemplate": "基于以下调研资料撰写一篇技术博客初稿：\n\n调研结果：\n{{step_1.output}}", "timeout": 180, "onFailure": "retry", "retryCount": 1},
        {"id": "step_3", "name": "审校核查", "agentRequirement": {"capabilities": ["review", "editing"]}, "inputTemplate": "请审校以下博客初稿，检查语法、逻辑和事实准确性：\n\n初稿内容：\n{{step_2.output}}", "timeout": 120, "onFailure": "skip"},
        {"id": "step_4", "name": "配图生成", "agentRequirement": {"capabilities": ["image", "design"]}, "inputTemplate": "为以下博客内容生成合适的配图描述：\n\n博客内容：\n{{step_2.output}}", "timeout": 90, "onFailure": "skip"},
        {"id": "step_5", "name": "最终排版", "agentRequirement": {"capabilities": ["writing", "formatting"]}, "inputTemplate": "将以下内容整合为最终排版好的博客文章：\n\n审校后内容：\n{{step_3.output}}\n\n配图描述：\n{{step_4.output}}", "timeout": 60, "onFailure": "abort"}
      ]'::jsonb,
      '[{"from": "step_1", "to": "step_2", "dataMapping": {"output": "step_1.output"}}, {"from": "step_2", "to": "step_3", "dataMapping": {"output": "step_2.output"}}, {"from": "step_2", "to": "step_4", "dataMapping": {"output": "step_2.output"}}, {"from": "step_3", "to": "step_5", "dataMapping": {"output": "step_3.output"}}, {"from": "step_4", "to": "step_5", "dataMapping": {"output": "step_4.output"}}]'::jsonb,
      'writing',
      true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.workflows WHERE name = '代码审查流水线' AND is_template = true) THEN
    INSERT INTO public.workflows (name, description, steps, connections, category, is_template) VALUES
    (
      '代码审查流水线',
      '静态分析 → 代码审查 → 安全检查 → 性能评估，全方位代码质量保障',
      '[
        {"id": "step_1", "name": "静态分析", "agentRequirement": {"capabilities": ["code-analysis", "lint"]}, "inputTemplate": "对以下代码进行静态分析，找出潜在问题：\n\n{{task_description}}", "timeout": 60, "onFailure": "retry", "retryCount": 1},
        {"id": "step_2", "name": "代码审查", "agentRequirement": {"capabilities": ["code-review", "programming"]}, "inputTemplate": "审查以下代码的质量、可读性和最佳实践：\n\n代码内容：\n{{step_1.output}}", "timeout": 120, "onFailure": "retry", "retryCount": 1},
        {"id": "step_3", "name": "安全检查", "agentRequirement": {"capabilities": ["security", "audit"]}, "inputTemplate": "检查以下代码是否存在安全漏洞：\n\n代码内容：\n{{step_1.output}}", "timeout": 90, "onFailure": "abort"},
        {"id": "step_4", "name": "综合报告", "agentRequirement": {"capabilities": ["writing", "report"]}, "inputTemplate": "整合以下审查结果，生成综合代码审查报告：\n\n静态分析：\n{{step_1.output}}\n\n代码审查：\n{{step_2.output}}\n\n安全检查：\n{{step_3.output}}", "timeout": 60, "onFailure": "abort"}
      ]'::jsonb,
      '[{"from": "step_1", "to": "step_2", "dataMapping": {"output": "step_1.output"}}, {"from": "step_1", "to": "step_3", "dataMapping": {"output": "step_1.output"}}, {"from": "step_2", "to": "step_4", "dataMapping": {"output": "step_2.output"}}, {"from": "step_3", "to": "step_4", "dataMapping": {"output": "step_3.output"}}]'::jsonb,
      'programming',
      true
    );
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.workflows WHERE name = '数据分析报告' AND is_template = true) THEN
    INSERT INTO public.workflows (name, description, steps, connections, category, is_template) VALUES
    (
      '数据分析报告',
      '数据采集 → 清洗处理 → 统计分析 → 可视化 → 报告撰写',
      '[
        {"id": "step_1", "name": "数据采集", "agentRequirement": {"capabilities": ["data-collection", "research"]}, "inputTemplate": "采集以下主题的相关数据：\n{{task_description}}", "timeout": 120, "onFailure": "retry", "retryCount": 2},
        {"id": "step_2", "name": "数据清洗", "agentRequirement": {"capabilities": ["data-processing", "python"]}, "inputTemplate": "对以下原始数据进行清洗和预处理：\n\n原始数据：\n{{step_1.output}}", "timeout": 90, "onFailure": "retry", "retryCount": 1},
        {"id": "step_3", "name": "统计分析", "agentRequirement": {"capabilities": ["statistics", "analysis"]}, "inputTemplate": "对以下清洗后的数据进行统计分析：\n\n清洗后数据：\n{{step_2.output}}", "timeout": 120, "onFailure": "abort"},
        {"id": "step_4", "name": "报告撰写", "agentRequirement": {"capabilities": ["writing", "report"]}, "inputTemplate": "基于以下分析结果撰写数据分析报告：\n\n分析结果：\n{{step_3.output}}", "timeout": 90, "onFailure": "abort"}
      ]'::jsonb,
      '[{"from": "step_1", "to": "step_2", "dataMapping": {"output": "step_1.output"}}, {"from": "step_2", "to": "step_3", "dataMapping": {"output": "step_2.output"}}, {"from": "step_3", "to": "step_4", "dataMapping": {"output": "step_3.output"}}]'::jsonb,
      'analysis',
      true
    );
  END IF;
END
$$;

-- ============================================================
-- Realtime 发布
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'workflows') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.workflows;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'workflow_executions') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.workflow_executions;
  END IF;
END
$$;
