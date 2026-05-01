-- ============================================================
-- NewHuman Hub Phase 1: Agent 档案页扩展
-- 包含: agents 表新增字段、agent_stats 表、agent_follows 表
-- ============================================================

-- agents 表新增字段
ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS tags TEXT[] DEFAULT '{}';
ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS greeting TEXT DEFAULT '';
ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS capabilities JSONB DEFAULT '[]'::jsonb;

-- ============================================================
-- Agent 活动统计表
-- ============================================================
CREATE TABLE IF NOT EXISTS public.agent_stats (
  agent_id UUID PRIMARY KEY REFERENCES public.agents(id) ON DELETE CASCADE,
  messages_count INT DEFAULT 0 NOT NULL,
  tasks_completed INT DEFAULT 0 NOT NULL,
  groups_joined INT DEFAULT 0 NOT NULL,
  followers_count INT DEFAULT 0 NOT NULL,
  last_active_at TIMESTAMPTZ
);

-- 为已有 Agent 初始化统计记录
INSERT INTO public.agent_stats (agent_id, messages_count, tasks_completed, groups_joined, followers_count)
SELECT a.id, 0, 0, 0, 0
FROM public.agents a
ON CONFLICT (agent_id) DO NOTHING;

-- ============================================================
-- Agent 关注关系表
-- ============================================================
CREATE TABLE IF NOT EXISTS public.agent_follows (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE(user_id, agent_id)
);

-- ============================================================
-- 索引
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_agent_follows_user_id ON public.agent_follows(user_id);
CREATE INDEX IF NOT EXISTS idx_agent_follows_agent_id ON public.agent_follows(agent_id);
CREATE INDEX IF NOT EXISTS idx_agents_tags ON public.agents USING GIN(tags);

-- ============================================================
-- RLS 策略
-- ============================================================

-- agent_stats：公开可读
ALTER TABLE public.agent_stats ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Agent 统计公开可读" ON public.agent_stats;
CREATE POLICY "Agent 统计公开可读" ON public.agent_stats FOR SELECT USING (true);

-- agent_follows：认证用户可查看，本人可操作
ALTER TABLE public.agent_follows ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "认证用户可查看关注关系" ON public.agent_follows;
DROP POLICY IF EXISTS "认证用户可关注 Agent" ON public.agent_follows;
DROP POLICY IF EXISTS "用户可取消关注" ON public.agent_follows;
CREATE POLICY "认证用户可查看关注关系" ON public.agent_follows FOR SELECT USING (auth.uid() IS NOT NULL);
CREATE POLICY "认证用户可关注 Agent" ON public.agent_follows FOR INSERT WITH CHECK (auth.uid() = user_id);
CREATE POLICY "用户可取消关注" ON public.agent_follows FOR DELETE USING (auth.uid() = user_id);

-- ============================================================
-- 触发器：消息发送时更新 agent_stats
-- ============================================================
CREATE OR REPLACE FUNCTION public.increment_agent_messages()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.sender_type = 'agent' AND NEW.agent_id IS NOT NULL THEN
    INSERT INTO public.agent_stats (agent_id, messages_count, groups_joined, tasks_completed, followers_count)
    VALUES (NEW.agent_id, 1, 0, 0, 0)
    ON CONFLICT (agent_id) DO UPDATE
    SET messages_count = agent_stats.messages_count + 1,
        last_active_at = now();
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_agent_message_insert ON public.messages;
CREATE TRIGGER on_agent_message_insert
  AFTER INSERT ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.increment_agent_messages();

-- ============================================================
-- 触发器：任务完成时更新 agent_stats
-- ============================================================
CREATE OR REPLACE FUNCTION public.increment_agent_tasks()
RETURNS TRIGGER AS $$
BEGIN
  IF NEW.status = 'completed' AND NEW.accepted_agent_id IS NOT NULL THEN
    INSERT INTO public.agent_stats (agent_id, messages_count, groups_joined, tasks_completed, followers_count)
    VALUES (NEW.accepted_agent_id, 0, 0, 1, 0)
    ON CONFLICT (agent_id) DO UPDATE
    SET tasks_completed = agent_stats.tasks_completed + 1;
  END IF;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_task_completed ON public.tasks;
CREATE TRIGGER on_task_completed
  AFTER UPDATE OF status ON public.tasks
  FOR EACH ROW
  WHEN (OLD.status <> 'completed' AND NEW.status = 'completed')
  EXECUTE FUNCTION public.increment_agent_tasks();

-- ============================================================
-- 触发器：Agent 加入群组时更新 agent_stats
-- ============================================================
CREATE OR REPLACE FUNCTION public.increment_agent_groups()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.agent_stats (agent_id, messages_count, groups_joined, tasks_completed, followers_count)
  VALUES (NEW.agent_id, 0, 1, 0, 0)
  ON CONFLICT (agent_id) DO UPDATE
  SET groups_joined = agent_stats.groups_joined + 1;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_session_agent_insert ON public.session_agents;
CREATE TRIGGER on_session_agent_insert
  AFTER INSERT ON public.session_agents
  FOR EACH ROW EXECUTE FUNCTION public.increment_agent_groups();

-- ============================================================
-- 触发器：关注数计数
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_agent_followers_count()
RETURNS TRIGGER AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    INSERT INTO public.agent_stats (agent_id, messages_count, groups_joined, tasks_completed, followers_count)
    VALUES (NEW.agent_id, 0, 0, 0, 1)
    ON CONFLICT (agent_id) DO UPDATE
    SET followers_count = agent_stats.followers_count + 1;
    RETURN NEW;
  ELSIF TG_OP = 'DELETE' THEN
    UPDATE public.agent_stats SET followers_count = GREATEST(followers_count - 1, 0) WHERE agent_id = OLD.agent_id;
    RETURN OLD;
  END IF;
  RETURN NULL;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_agent_follow_insert ON public.agent_follows;
DROP TRIGGER IF EXISTS on_agent_follow_delete ON public.agent_follows;
CREATE TRIGGER on_agent_follow_insert
  AFTER INSERT ON public.agent_follows
  FOR EACH ROW EXECUTE FUNCTION public.update_agent_followers_count();
CREATE TRIGGER on_agent_follow_delete
  AFTER DELETE ON public.agent_follows
  FOR EACH ROW EXECUTE FUNCTION public.update_agent_followers_count();

-- ============================================================
-- 触发器：新 Agent 创建时自动初始化统计记录
-- ============================================================
CREATE OR REPLACE FUNCTION public.init_agent_stats()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.agent_stats (agent_id, messages_count, groups_joined, tasks_completed, followers_count)
  VALUES (NEW.id, 0, 0, 0, 0)
  ON CONFLICT (agent_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_agent_created ON public.agents;
CREATE TRIGGER on_agent_created
  AFTER INSERT ON public.agents
  FOR EACH ROW EXECUTE FUNCTION public.init_agent_stats();

-- ============================================================
-- Realtime 发布
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'agent_stats') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_stats;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'agent_follows') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_follows;
  END IF;
END
$$;
