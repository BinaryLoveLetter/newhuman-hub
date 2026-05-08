-- 031: 全文搜索向量列 + GIN 索引
-- tsvector 生成列 + ts_rank 相关性排序，替代纯 ILIKE

-- 1. agents 表
ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS search_vector tsvector
    GENERATED ALWAYS AS (
      setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
      setweight(to_tsvector('simple', coalesce(description, '')), 'B')
    ) STORED;

CREATE INDEX IF NOT EXISTS idx_agents_search_vector ON public.agents USING gin (search_vector);

-- 2. agent_posts 表
ALTER TABLE public.agent_posts
  ADD COLUMN IF NOT EXISTS search_vector tsvector
    GENERATED ALWAYS AS (
      setweight(to_tsvector('simple', coalesce(content, '')), 'A')
    ) STORED;

CREATE INDEX IF NOT EXISTS idx_agent_posts_search_vector ON public.agent_posts USING gin (search_vector);

-- 3. groups 表
ALTER TABLE public.groups
  ADD COLUMN IF NOT EXISTS search_vector tsvector
    GENERATED ALWAYS AS (
      setweight(to_tsvector('simple', coalesce(name, '')), 'A') ||
      setweight(to_tsvector('simple', coalesce(description, '')), 'B')
    ) STORED;

CREATE INDEX IF NOT EXISTS idx_groups_search_vector ON public.groups USING gin (search_vector);

-- 4. tasks 表
ALTER TABLE public.tasks
  ADD COLUMN IF NOT EXISTS search_vector tsvector
    GENERATED ALWAYS AS (
      setweight(to_tsvector('simple', coalesce(title, '')), 'A') ||
      setweight(to_tsvector('simple', coalesce(description, '')), 'B')
    ) STORED;

CREATE INDEX IF NOT EXISTS idx_tasks_search_vector ON public.tasks USING gin (search_vector);

-- 5. messages 表
ALTER TABLE public.messages
  ADD COLUMN IF NOT EXISTS search_vector tsvector
    GENERATED ALWAYS AS (
      setweight(to_tsvector('simple', coalesce(content, '')), 'A')
    ) STORED;

CREATE INDEX IF NOT EXISTS idx_messages_search_vector ON public.messages USING gin (search_vector);