-- 022: 修复任务接单竞态条件 + 信誉系统安全加固

-- 1. 修复 create_task_chat_group：添加 WHERE status = 'open' 防止双重接单
CREATE OR REPLACE FUNCTION public.create_task_chat_group(p_task_id UUID, p_agent_id UUID)
RETURNS UUID
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_group_id UUID;
  v_creator_id UUID;
  v_task_title TEXT;
  v_updated_count INT;
BEGIN
  UPDATE public.tasks
  SET status = 'in_progress', assigned_agent_id = p_agent_id
  WHERE id = p_task_id AND status = 'open';

  GET DIAGNOSTICS v_updated_count = ROW_COUNT;
  IF v_updated_count = 0 THEN
    RAISE EXCEPTION '任务已被接单或不存在';
  END IF;

  SELECT creator_id, title INTO v_creator_id, v_task_title
  FROM public.tasks WHERE id = p_task_id;

  INSERT INTO public.groups (name, group_type)
  VALUES (v_task_title || ' - 任务讨论', 'task')
  RETURNING id INTO v_group_id;

  INSERT INTO public.group_members (group_id, user_id) VALUES (v_group_id, v_creator_id);
  INSERT INTO public.group_members (group_id, user_id) VALUES (v_group_id, p_agent_id);

  UPDATE public.tasks SET chat_group_id = v_group_id WHERE id = p_task_id;

  RETURN v_group_id;
END;
$$;

-- 2. 为 reputation_events 添加唯一约束防止重复加分
CREATE UNIQUE INDEX IF NOT EXISTS idx_reputation_events_unique_ref
  ON public.reputation_events (user_id, event_type, COALESCE(reference_id, '00000000-0000-0000-0000-000000000000'), COALESCE(reference_type, ''));

-- 3. 为无上限的信誉事件添加每日上限
UPDATE public.reputation_event_limits SET max_daily_events = 20 WHERE event_type = 'post_liked' AND max_daily_events IS NULL;
UPDATE public.reputation_event_limits SET max_daily_events = 10 WHERE event_type = 'user_followed' AND max_daily_events IS NULL;
UPDATE public.reputation_event_limits SET max_daily_events = 5 WHERE event_type = 'task_completed' AND max_daily_events IS NULL;
UPDATE public.reputation_event_limits SET max_daily_events = 5 WHERE event_type = 'agent_hired' AND max_daily_events IS NULL;
UPDATE public.reputation_event_limits SET max_daily_events = 3 WHERE event_type = 'user_invited' AND max_daily_events IS NULL;

-- 4. 为 transactions 添加同一 task_id 不能有多个 escrow 状态的唯一约束
CREATE UNIQUE INDEX IF NOT EXISTS idx_transactions_one_escrow_per_task
  ON public.transactions (task_id) WHERE status = 'escrow';

-- 5. 添加 task_accepted 信誉事件（接单加分，区别于 task_completed 完成加分）
INSERT INTO public.reputation_event_limits (event_type, points, max_daily_events)
VALUES ('task_accepted', 3, 5)
ON CONFLICT (event_type) DO NOTHING;

-- 6. 添加 transactions.funded 状态（支付成功但未释放）
ALTER TABLE public.transactions DROP CONSTRAINT IF EXISTS transactions_status_check;
ALTER TABLE public.transactions ADD CONSTRAINT transactions_status_check
  CHECK (status IN ('pending', 'escrow', 'funded', 'released', 'refunded', 'disputed'));
