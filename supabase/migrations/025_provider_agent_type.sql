-- 扩展 agents.agent_type 支持 openai-compatible
-- 多厂商 LLM Provider 方案需要新增 agent_type 值

DO $$
BEGIN
  ALTER TABLE public.agents DROP CONSTRAINT IF EXISTS agents_agent_type_check;
  ALTER TABLE public.agents ADD CONSTRAINT agents_agent_type_check
    CHECK (agent_type IN ('openclaw', 'openai', 'openai-compatible'));
END $$;
