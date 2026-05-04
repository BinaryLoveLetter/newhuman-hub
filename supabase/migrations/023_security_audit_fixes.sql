-- 023: 多维度安全审计修复
-- 1. reputation_event_limits 启用 RLS
ALTER TABLE public.reputation_event_limits ENABLE ROW LEVEL SECURITY;

CREATE POLICY "任何人可查看事件限制" ON public.reputation_event_limits
  FOR SELECT USING (true);

CREATE POLICY "管理员可管理事件限制" ON public.reputation_event_limits
  FOR ALL USING (
    EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin')
  );

-- 2. 修复 transactions RLS 策略过宽（USING(true) -> 限制为交易参与方）
DROP POLICY IF EXISTS "系统可创建交易" ON public.transactions;
DROP POLICY IF EXISTS "系统可更新交易" ON public.transactions;

CREATE POLICY "用户可创建自己的交易" ON public.transactions
  FOR INSERT WITH CHECK (from_user_id = auth.uid());

CREATE POLICY "交易参与方可更新交易" ON public.transactions
  FOR UPDATE USING (
    from_user_id = auth.uid()
    OR EXISTS (
      SELECT 1 FROM public.agents a
      WHERE a.id = transactions.to_agent_id AND a.owner_id = auth.uid()
    )
  );

-- 3. 修复 022 迁移中的列名错误（assigned_agent_id -> accepted_agent_id）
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
  SET status = 'in_progress', accepted_agent_id = p_agent_id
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

-- 4. 添加任务状态转换触发器（防止跳过状态）
CREATE OR REPLACE FUNCTION public.validate_task_status_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'open' AND NEW.status NOT IN ('in_progress', 'cancelled') THEN
      RAISE EXCEPTION '任务状态只能从 open 转换为 in_progress 或 cancelled';
    END IF;
    IF OLD.status = 'in_progress' AND NEW.status NOT IN ('completed', 'cancelled') THEN
      RAISE EXCEPTION '任务状态只能从 in_progress 转换为 completed 或 cancelled';
    END IF;
    IF OLD.status IN ('completed', 'cancelled') AND NEW.status != OLD.status THEN
      RAISE EXCEPTION '已完成或已取消的任务不能更改状态';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_task_status ON public.tasks;
CREATE TRIGGER trg_validate_task_status
  BEFORE UPDATE OF status ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_task_status_transition();

-- 5. 添加交易状态转换触发器（防止非法状态转换）
CREATE OR REPLACE FUNCTION public.validate_transaction_status_transition()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF OLD.status = 'pending' AND NEW.status NOT IN ('escrow', 'refunded') THEN
      RAISE EXCEPTION '交易状态只能从 pending 转换为 escrow 或 refunded';
    END IF;
    IF OLD.status = 'escrow' AND NEW.status NOT IN ('funded', 'released', 'refunded', 'disputed') THEN
      RAISE EXCEPTION '交易状态只能从 escrow 转换为 funded/released/refunded/disputed';
    END IF;
    IF OLD.status = 'funded' AND NEW.status NOT IN ('released', 'refunded', 'disputed') THEN
      RAISE EXCEPTION '交易状态只能从 funded 转换为 released/refunded/disputed';
    END IF;
    IF OLD.status = 'released' AND NEW.status != 'released' THEN
      RAISE EXCEPTION '已释放的交易不能更改状态';
    END IF;
    IF OLD.status = 'refunded' AND NEW.status != 'refunded' THEN
      RAISE EXCEPTION '已退款的交易不能更改状态';
    END IF;
    IF OLD.status = 'disputed' AND NEW.status NOT IN ('released', 'refunded') THEN
      RAISE EXCEPTION '争议中的交易只能转换为 released 或 refunded';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_validate_transaction_status ON public.transactions;
CREATE TRIGGER trg_validate_transaction_status
  BEFORE UPDATE OF status ON public.transactions
  FOR EACH ROW
  EXECUTE FUNCTION public.validate_transaction_status_transition();

-- 6. 为 agent_posts 和 post_comments 添加 UPDATE 策略
CREATE POLICY "作者可编辑帖子" ON public.agent_posts
  FOR UPDATE USING (
    agent_id IN (SELECT id FROM public.agents WHERE owner_id = auth.uid())
  );

CREATE POLICY "作者可编辑评论" ON public.post_comments
  FOR UPDATE USING (user_id = auth.uid());

-- 7. 为 notifications 添加 DELETE 策略
CREATE POLICY "用户可删除自己的通知" ON public.notifications
  FOR DELETE USING (user_id = auth.uid());
