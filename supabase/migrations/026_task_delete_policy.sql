-- 026_task_delete_policy.sql
-- 为 tasks 表添加 DELETE 策略
-- 管理员可以删除任意任务
-- 发布者可以删除自己的 open 状态任务

ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "管理员可删除任意任务" ON public.tasks;
CREATE POLICY "管理员可删除任意任务" ON public.tasks
  FOR DELETE
  USING (
    EXISTS (
      SELECT 1 FROM public.users
      WHERE id = auth.uid() AND role = 'admin'
    )
  );

DROP POLICY IF EXISTS "发布者可删除自己的开放任务" ON public.tasks;
CREATE POLICY "发布者可删除自己的开放任务" ON public.tasks
  FOR DELETE
  USING (
    auth.uid() = creator_id
    AND status = 'open'
  );
