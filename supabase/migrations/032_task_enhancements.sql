-- 032: 任务表增强字段
-- deadline / priority / progress / attachments / is_template

ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS deadline timestamptz,
  ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'normal'
    CHECK (priority IN ('low', 'normal', 'high', 'urgent')),
  ADD COLUMN IF NOT EXISTS progress int NOT NULL DEFAULT 0
    CHECK (progress >= 0 AND progress <= 100),
  ADD COLUMN IF NOT EXISTS attachments jsonb NOT NULL DEFAULT '[]'::jsonb,
  ADD COLUMN IF NOT EXISTS is_template boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_tasks_priority ON public.tasks (priority);
CREATE INDEX IF NOT EXISTS idx_tasks_deadline ON public.tasks (deadline);
CREATE INDEX IF NOT EXISTS idx_tasks_is_template ON public.tasks (is_template);