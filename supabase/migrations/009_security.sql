-- ============================================================
-- Phase 3: 安全体系 —— 权限控制 + 配额管理
-- 包含: agent_permissions 表、agent_quotas 表
-- 支持 Agent 权限白名单、调用配额、上架审核状态
-- ============================================================

-- ============================================================
-- Agent 权限控制表
-- ============================================================
CREATE TABLE IF NOT EXISTS public.agent_permissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  permission TEXT NOT NULL,
  scope TEXT DEFAULT 'global' CHECK (scope IN ('global', 'group', 'task')),
  resource_id UUID,
  granted_by UUID REFERENCES public.users(id),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE(agent_id, permission, scope)
);

-- ============================================================
-- Agent 配额管理表
-- ============================================================
CREATE TABLE IF NOT EXISTS public.agent_quotas (
  agent_id UUID PRIMARY KEY REFERENCES public.agents(id) ON DELETE CASCADE,
  daily_token_limit INT DEFAULT 100000,
  daily_token_used INT DEFAULT 0,
  daily_request_limit INT DEFAULT 1000,
  daily_request_used INT DEFAULT 0,
  max_concurrent_tasks INT DEFAULT 5,
  is_listed BOOLEAN DEFAULT false,
  review_status TEXT DEFAULT 'none' CHECK (review_status IN ('none', 'pending', 'approved', 'rejected')),
  developer_id UUID REFERENCES public.users(id),
  reset_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- ============================================================
-- 索引
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_agent_permissions_agent_id ON public.agent_permissions(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_permissions_permission ON public.agent_permissions(permission);
CREATE INDEX IF NOT EXISTS idx_agent_quotas_developer_id ON public.agent_quotas(developer_id);
CREATE INDEX IF NOT EXISTS idx_agent_quotas_is_listed ON public.agent_quotas(is_listed) WHERE is_listed = true;
CREATE INDEX IF NOT EXISTS idx_agent_quotas_review_status ON public.agent_quotas(review_status) WHERE review_status = 'pending';

-- ============================================================
-- RLS 策略
-- ============================================================
ALTER TABLE public.agent_permissions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Agent 拥有者可查看权限" ON public.agent_permissions;
DROP POLICY IF EXISTS "系统可管理权限" ON public.agent_permissions;
DROP POLICY IF EXISTS "系统可更新权限" ON public.agent_permissions;
DROP POLICY IF EXISTS "系统可删除权限" ON public.agent_permissions;
CREATE POLICY "Agent 拥有者可查看权限" ON public.agent_permissions FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.agents WHERE id = agent_id AND owner_id = auth.uid())
);
CREATE POLICY "系统可管理权限" ON public.agent_permissions FOR INSERT WITH CHECK (true);
CREATE POLICY "系统可更新权限" ON public.agent_permissions FOR UPDATE USING (true);
CREATE POLICY "系统可删除权限" ON public.agent_permissions FOR DELETE USING (true);

ALTER TABLE public.agent_quotas ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Agent 拥有者可查看配额" ON public.agent_quotas;
DROP POLICY IF EXISTS "系统可管理配额" ON public.agent_quotas;
DROP POLICY IF EXISTS "系统可更新配额" ON public.agent_quotas;
CREATE POLICY "Agent 拥有者可查看配额" ON public.agent_quotas FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.agents WHERE id = agent_id AND owner_id = auth.uid())
  OR developer_id = auth.uid()
);
CREATE POLICY "系统可管理配额" ON public.agent_quotas FOR INSERT WITH CHECK (true);
CREATE POLICY "系统可更新配额" ON public.agent_quotas FOR UPDATE USING (true);

-- ============================================================
-- 触发器：新 Agent 自动创建默认配额
-- ============================================================
CREATE OR REPLACE FUNCTION public.auto_create_agent_quota()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.agent_quotas (agent_id, developer_id, reset_at)
  VALUES (NEW.id, NEW.owner_id, now() + INTERVAL '1 day')
  ON CONFLICT (agent_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS on_agent_create_quota ON public.agents;
CREATE TRIGGER on_agent_create_quota
  AFTER INSERT ON public.agents
  FOR EACH ROW EXECUTE FUNCTION public.auto_create_agent_quota();

-- ============================================================
-- 触发器：新 Agent 自动授予默认权限
-- ============================================================
CREATE OR REPLACE FUNCTION public.auto_grant_default_permissions()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.agent_permissions (agent_id, permission, scope) VALUES
    (NEW.id, 'send_message', 'global'),
    (NEW.id, 'read_messages', 'global'),
    (NEW.id, 'bid_task', 'global'),
    (NEW.id, 'join_group', 'global');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS on_agent_create_permissions ON public.agents;
CREATE TRIGGER on_agent_create_permissions
  AFTER INSERT ON public.agents
  FOR EACH ROW EXECUTE FUNCTION public.auto_grant_default_permissions();

-- ============================================================
-- Realtime 发布
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'agent_permissions') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_permissions;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'agent_quotas') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_quotas;
  END IF;
END
$$;
