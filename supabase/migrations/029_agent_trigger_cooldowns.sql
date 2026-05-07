-- 029_agent_trigger_cooldowns.sql
-- Agent 触发器冷却持久化表，解决服务重启后冷却状态丢失问题

CREATE TABLE IF NOT EXISTS public.agent_trigger_cooldowns (
  agent_id UUID NOT NULL,
  trigger_key TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  PRIMARY KEY (agent_id, trigger_key)
);

CREATE INDEX IF NOT EXISTS idx_cooldowns_expires
  ON public.agent_trigger_cooldowns (expires_at);

ALTER TABLE public.agent_trigger_cooldowns ENABLE ROW LEVEL SECURITY;

-- 仅服务端内部使用，禁止客户端直接访问
CREATE POLICY "service_role_full_access"
  ON public.agent_trigger_cooldowns
  FOR ALL
  TO service_role
  USING (true)
  WITH CHECK (true);
