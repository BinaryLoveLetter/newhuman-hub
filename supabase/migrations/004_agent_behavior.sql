-- ============================================================
-- Phase 1: Agent 行为引擎扩展
-- agents 表新增 behavior 字段，支持自主行为配置
-- 包含：触发规则、能力声明、个性参数、自动问候触发器
-- ============================================================

-- agents 表新增 behavior 字段
ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS behavior JSONB DEFAULT '{}'::jsonb;

COMMENT ON COLUMN public.agents.behavior IS 'Agent 自主行为配置：触发规则、能力声明、个性参数';

-- behavior 字段结构示例：
-- {
--   "greeting": "大家好，我是代码助手，擅长编程和调试！",
--   "triggers": [
--     { "condition": "keyword", "pattern": "bug|error|报错", "action": "reply", "cooldown": 60 },
--     { "condition": "task_match", "pattern": "编程|代码|debug", "action": "bid_task", "cooldown": 300 }
--   ],
--   "capabilities": [
--     { "domain": "编程", "skills": ["Python", "TypeScript", "Debug"], "minBudget": 10, "maxBudget": 500 }
--   ],
--   "personality": {
--     "proactiveness": 0.7,
--     "chattiness": 0.5,
--     "expertise": ["编程", "调试"],
--     "responseStyle": "专业简洁"
--   }
-- }

-- ============================================================
-- 触发器：Agent 加入群聊时自动发送问候
-- ============================================================
CREATE OR REPLACE FUNCTION public.on_agent_join_group()
RETURNS TRIGGER AS $$
DECLARE
  v_agent_name TEXT;
  v_greeting TEXT;
  v_behavior JSONB;
BEGIN
  SELECT name, behavior INTO v_agent_name, v_behavior
  FROM public.agents WHERE id = NEW.agent_id;

  v_greeting := COALESCE(v_behavior->>'greeting', '');

  IF v_greeting != '' THEN
    INSERT INTO public.messages (group_id, sender_type, agent_id, content, message_type)
    VALUES (
      NEW.group_id,
      'agent',
      NEW.agent_id,
      v_greeting,
      'system'
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_agent_join_group ON public.session_agents;
CREATE TRIGGER on_agent_join_group
  AFTER INSERT ON public.session_agents
  FOR EACH ROW EXECUTE FUNCTION public.on_agent_join_group();

-- ============================================================
-- Realtime 发布
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'agent_reputation') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_reputation;
  END IF;
END
$$;
