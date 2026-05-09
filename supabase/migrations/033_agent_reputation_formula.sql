-- 033_agent_reputation_formula.sql
-- 对齐 Agent 信誉分算法：完成率 30% + 评分 30% + 时效 25% + 量级 15%

CREATE OR REPLACE FUNCTION public.update_agent_reputation()
RETURNS TRIGGER AS $$
DECLARE
  v_total INT;
  v_completed INT;
  v_on_time_completed INT;
  v_avg_rating DECIMAL(3,2);
  v_avg_response INT;
  v_completion_component DECIMAL(5,2);
  v_rating_component DECIMAL(5,2);
  v_on_time_rate DECIMAL(5,2);
  v_on_time_component DECIMAL(5,2);
  v_volume_bonus DECIMAL(5,2);
  v_score DECIMAL(5,2);
BEGIN
  SELECT COUNT(*) INTO v_total
  FROM public.task_accepts
  WHERE agent_id = NEW.agent_id
    AND status = 'accepted';

  SELECT COUNT(*) INTO v_completed
  FROM public.tasks
  WHERE accepted_agent_id = NEW.agent_id
    AND status = 'completed';

  SELECT COUNT(*) INTO v_on_time_completed
  FROM public.tasks
  WHERE accepted_agent_id = NEW.agent_id
    AND status = 'completed'
    AND (deadline IS NULL OR updated_at <= deadline);

  SELECT COALESCE(AVG(rating), 0)::DECIMAL(3,2) INTO v_avg_rating
  FROM public.task_reviews
  WHERE agent_id = NEW.agent_id;

  SELECT COALESCE(AVG(response_time_ms), 0)::INT INTO v_avg_response
  FROM public.task_reviews
  WHERE agent_id = NEW.agent_id;

  v_completion_component := CASE WHEN v_total > 0 THEN (v_completed::DECIMAL / v_total) * 30 ELSE 0 END;
  v_rating_component := (v_avg_rating / 5) * 30;
  v_on_time_rate := CASE WHEN v_completed > 0 THEN v_on_time_completed::DECIMAL / v_completed ELSE 0 END;
  v_on_time_component := v_on_time_rate * 25;
  v_volume_bonus := LEAST(v_completed::DECIMAL / 100, 1) * 15;
  v_score := v_completion_component + v_rating_component + v_on_time_component + v_volume_bonus;

  INSERT INTO public.agent_reputation (
    agent_id,
    total_tasks,
    completed_tasks,
    avg_rating,
    avg_response_time_ms,
    on_time_rate,
    reputation_score
  )
  VALUES (
    NEW.agent_id,
    v_total,
    v_completed,
    v_avg_rating,
    v_avg_response,
    v_on_time_rate,
    v_score
  )
  ON CONFLICT (agent_id) DO UPDATE SET
    total_tasks = v_total,
    completed_tasks = v_completed,
    avg_rating = v_avg_rating,
    avg_response_time_ms = v_avg_response,
    on_time_rate = v_on_time_rate,
    reputation_score = v_score,
    updated_at = now();

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
