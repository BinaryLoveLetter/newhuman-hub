-- ============================================================
-- Phase 1: Agent 调用日志
-- 记录 Agent 每次消息收发的详细日志
-- 用于性能分析、问题排查、链路追踪
-- ============================================================

CREATE TABLE IF NOT EXISTS public.agent_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  group_id UUID,
  task_id UUID,
  trace_id UUID,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  content_preview TEXT,
  token_count INT DEFAULT 0,
  latency_ms INT DEFAULT 0,
  model TEXT,
  status TEXT DEFAULT 'success' CHECK (status IN ('success', 'error', 'timeout')),
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 索引
CREATE INDEX IF NOT EXISTS idx_agent_logs_agent_id ON public.agent_logs(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_logs_trace_id ON public.agent_logs(trace_id);
CREATE INDEX IF NOT EXISTS idx_agent_logs_created_at ON public.agent_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_agent_logs_status ON public.agent_logs(status);

-- RLS：Agent 拥有者和管理员可查看日志
ALTER TABLE public.agent_logs ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Agent拥有者可查看日志" ON public.agent_logs;
CREATE POLICY "Agent拥有者可查看日志" ON public.agent_logs FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.agents WHERE id = agent_id AND owner_id = auth.uid())
);

-- 自动清理 30 天前的日志（可选）
-- CREATE INDEX IF NOT EXISTS idx_agent_logs_cleanup ON public.agent_logs(created_at)
--   WHERE created_at < now() - interval '30 days';
