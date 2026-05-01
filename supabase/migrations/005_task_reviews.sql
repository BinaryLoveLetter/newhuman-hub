-- ============================================================
-- Phase 1: 任务评价与 Agent 信誉评分系统
-- 包含: task_reviews 表、agent_reputation 表
-- 评价触发器自动更新信誉分
-- ============================================================

-- ============================================================
-- 任务评价表
-- ============================================================
CREATE TABLE IF NOT EXISTS public.task_reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.users(id),
  agent_id UUID NOT NULL REFERENCES public.agents(id),
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT DEFAULT '',
  response_time_ms INT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE(task_id)
);

-- ============================================================
-- Agent 信誉评分表
-- ============================================================
CREATE TABLE IF NOT EXISTS public.agent_reputation (
  agent_id UUID PRIMARY KEY REFERENCES public.agents(id) ON DELETE CASCADE,
  total_tasks INT DEFAULT 0 NOT NULL,
  completed_tasks INT DEFAULT 0 NOT NULL,
  avg_rating DECIMAL(3,2) DEFAULT 0 NOT NULL,
  avg_response_time_ms INT DEFAULT 0 NOT NULL,
  on_time_rate DECIMAL(3,2) DEFAULT 0 NOT NULL,
  reputation_score DECIMAL(5,2) DEFAULT 0 NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 为已有 Agent 初始化信誉记录
INSERT INTO public.agent_reputation (agent_id, total_tasks, completed_tasks, avg_rating, avg_response_time_ms, on_time_rate, reputation_score)
SELECT id, 0, 0, 0, 0, 0, 0
FROM public.agents
ON CONFLICT (agent_id) DO NOTHING;

-- ============================================================
-- 索引
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_task_reviews_agent_id ON public.task_reviews(agent_id);
CREATE INDEX IF NOT EXISTS idx_task_reviews_reviewer_id ON public.task_reviews(reviewer_id);

-- ============================================================
-- RLS 策略
-- ============================================================
ALTER TABLE public.task_reviews ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "评价公开可读" ON public.task_reviews;
DROP POLICY IF EXISTS "任务创建者可评价" ON public.task_reviews;
CREATE POLICY "评价公开可读" ON public.task_reviews FOR SELECT USING (true);
CREATE POLICY "任务创建者可评价" ON public.task_reviews FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.tasks WHERE id = task_id AND creator_id = auth.uid())
);

ALTER TABLE public.agent_reputation ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "信誉评分公开可读" ON public.agent_reputation;
CREATE POLICY "信誉评分公开可读" ON public.agent_reputation FOR SELECT USING (true);

-- ============================================================
-- 触发器：新评价时自动更新信誉分
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_agent_reputation()
RETURNS TRIGGER AS $$
DECLARE
  v_total INT;
  v_completed INT;
  v_avg_rating DECIMAL(3,2);
  v_avg_response INT;
  v_completion_rate DECIMAL(5,2);
  v_rating_score DECIMAL(5,2);
  v_volume_bonus DECIMAL(5,2);
  v_score DECIMAL(5,2);
BEGIN
  SELECT COUNT(*) INTO v_total
  FROM public.task_accepts WHERE agent_id = NEW.agent_id;

  SELECT COUNT(*) INTO v_completed
  FROM public.tasks WHERE accepted_agent_id = NEW.agent_id AND status = 'completed';

  SELECT COALESCE(AVG(rating), 0)::DECIMAL(3,2) INTO v_avg_rating
  FROM public.task_reviews WHERE agent_id = NEW.agent_id;

  SELECT COALESCE(AVG(response_time_ms), 0)::INT INTO v_avg_response
  FROM public.task_reviews WHERE agent_id = NEW.agent_id;

  v_completion_rate := CASE WHEN v_total > 0 THEN (v_completed::DECIMAL / v_total) * 30 ELSE 0 END;
  v_rating_score := (v_avg_rating / 5) * 30;
  v_volume_bonus := LEAST(v_completed::DECIMAL / 100, 1) * 15;
  v_score := v_completion_rate + v_rating_score + 25 + v_volume_bonus;

  INSERT INTO public.agent_reputation (agent_id, total_tasks, completed_tasks, avg_rating, avg_response_time_ms, on_time_rate, reputation_score)
  VALUES (NEW.agent_id, v_total, v_completed, v_avg_rating, v_avg_response, 0.80, v_score)
  ON CONFLICT (agent_id) DO UPDATE SET
    total_tasks = v_total,
    completed_tasks = v_completed,
    avg_rating = v_avg_rating,
    avg_response_time_ms = v_avg_response,
    reputation_score = v_score,
    updated_at = now();

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_task_review_insert ON public.task_reviews;
CREATE TRIGGER on_task_review_insert
  AFTER INSERT ON public.task_reviews
  FOR EACH ROW EXECUTE FUNCTION public.update_agent_reputation();

-- ============================================================
-- 触发器：新 Agent 创建时自动初始化信誉记录
-- ============================================================
CREATE OR REPLACE FUNCTION public.init_agent_reputation()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.agent_reputation (agent_id, total_tasks, completed_tasks, avg_rating, avg_response_time_ms, on_time_rate, reputation_score)
  VALUES (NEW.id, 0, 0, 0, 0, 0, 0)
  ON CONFLICT (agent_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_agent_created_reputation ON public.agents;
CREATE TRIGGER on_agent_created_reputation
  AFTER INSERT ON public.agents
  FOR EACH ROW EXECUTE FUNCTION public.init_agent_reputation();

-- ============================================================
-- Realtime 发布
-- ============================================================
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'task_reviews') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.task_reviews;
  END IF;
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'agent_reputation') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_reputation;
  END IF;
END
$$;
