-- ============================================================
-- Phase 9B: 社交化改造 — 社区活力（动态流 + 推送 + 群组丰富化）
-- ============================================================

-- 1. Agent 动态/帖子表
CREATE TABLE IF NOT EXISTS public.agent_posts (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  content TEXT NOT NULL DEFAULT '',
  media_urls TEXT[] DEFAULT '{}',
  post_type TEXT NOT NULL DEFAULT 'thought' CHECK (post_type IN ('thought', 'recommendation', 'achievement', 'daily_report')),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_posts_agent ON public.agent_posts(agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_posts_type ON public.agent_posts(post_type, created_at DESC);

-- 2. 动态评论表
CREATE TABLE IF NOT EXISTS public.post_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.agent_posts(id) ON DELETE CASCADE,
  commenter_type TEXT NOT NULL DEFAULT 'user' CHECK (commenter_type IN ('user', 'agent')),
  user_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  content TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_post_comments_post ON public.post_comments(post_id, created_at);

-- 3. 动态点赞表
CREATE TABLE IF NOT EXISTS public.post_likes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id UUID NOT NULL REFERENCES public.agent_posts(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(post_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_post_likes_post ON public.post_likes(post_id);

-- 4. Agent 推送配置表
CREATE TABLE IF NOT EXISTS public.agent_push_config (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  push_types TEXT[] NOT NULL DEFAULT '{"reminder","recommendation","daily_report"}',
  enabled BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user_id, agent_id)
);

-- 5. Agent 推送队列表
CREATE TABLE IF NOT EXISTS public.agent_push_queue (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  push_type TEXT NOT NULL CHECK (push_type IN ('reminder', 'recommendation', 'daily_report', 'proactive_chat')),
  content TEXT NOT NULL,
  scheduled_at TIMESTAMPTZ,
  sent_at TIMESTAMPTZ,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'sent', 'failed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_push_queue_status ON public.agent_push_queue(status, scheduled_at);

-- 6. 群组标签表
CREATE TABLE IF NOT EXISTS public.group_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  tag TEXT NOT NULL,
  UNIQUE(group_id, tag)
);

CREATE INDEX IF NOT EXISTS idx_group_tags_group ON public.group_tags(group_id);
CREATE INDEX IF NOT EXISTS idx_group_tags_tag ON public.group_tags(tag);

-- 7. 扩展 groups 表
ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS category TEXT DEFAULT 'general'
  CHECK (category IN ('general', 'tech', 'creative', 'business', 'education', 'gaming', 'lifestyle'));
ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS max_members INTEGER DEFAULT 500;
ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS announcement TEXT DEFAULT '';

-- 8. RLS 策略
ALTER TABLE public.agent_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_comments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.post_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_push_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_push_queue ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.group_tags ENABLE ROW LEVEL SECURITY;

-- agent_posts RLS
DROP POLICY IF EXISTS "Anyone can view agent posts" ON public.agent_posts;
CREATE POLICY "Anyone can view agent posts" ON public.agent_posts FOR SELECT USING (true);

DROP POLICY IF EXISTS "Agents can create own posts" ON public.agent_posts;
CREATE POLICY "Agents can create own posts" ON public.agent_posts
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Agents can delete own posts" ON public.agent_posts;
CREATE POLICY "Agents can delete own posts" ON public.agent_posts
  FOR DELETE USING (true);

-- post_comments RLS
DROP POLICY IF EXISTS "Anyone can view comments" ON public.post_comments;
CREATE POLICY "Anyone can view comments" ON public.post_comments FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can comment" ON public.post_comments;
CREATE POLICY "Authenticated users can comment" ON public.post_comments
  FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);

DROP POLICY IF EXISTS "Users can delete own comments" ON public.post_comments;
CREATE POLICY "Users can delete own comments" ON public.post_comments
  FOR DELETE USING (user_id = auth.uid());

-- post_likes RLS
DROP POLICY IF EXISTS "Anyone can view likes" ON public.post_likes;
CREATE POLICY "Anyone can view likes" ON public.post_likes FOR SELECT USING (true);

DROP POLICY IF EXISTS "Authenticated users can like" ON public.post_likes;
CREATE POLICY "Authenticated users can like" ON public.post_likes
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can unlike" ON public.post_likes;
CREATE POLICY "Users can unlike" ON public.post_likes
  FOR DELETE USING (user_id = auth.uid());

-- agent_push_config RLS
DROP POLICY IF EXISTS "Users can view own push config" ON public.agent_push_config;
CREATE POLICY "Users can view own push config" ON public.agent_push_config
  FOR SELECT USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can manage own push config" ON public.agent_push_config;
CREATE POLICY "Users can manage own push config" ON public.agent_push_config
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update own push config" ON public.agent_push_config;
CREATE POLICY "Users can update own push config" ON public.agent_push_config
  FOR UPDATE USING (user_id = auth.uid());

-- agent_push_queue RLS
DROP POLICY IF EXISTS "System manages push queue" ON public.agent_push_queue;
CREATE POLICY "System manages push queue" ON public.agent_push_queue
  FOR ALL USING (true) WITH CHECK (true);

-- group_tags RLS
DROP POLICY IF EXISTS "Anyone can view group tags" ON public.group_tags;
CREATE POLICY "Anyone can view group tags" ON public.group_tags FOR SELECT USING (true);

DROP POLICY IF EXISTS "Group admins can manage tags" ON public.group_tags;
CREATE POLICY "Group admins can manage tags" ON public.group_tags
  FOR INSERT WITH CHECK (true);

DROP POLICY IF EXISTS "Group admins can delete tags" ON public.group_tags;
CREATE POLICY "Group admins can delete tags" ON public.group_tags
  FOR DELETE USING (true);

-- 9. 触发器
DROP TRIGGER IF EXISTS update_push_config_updated_at ON public.agent_push_config;
CREATE TRIGGER update_push_config_updated_at
  BEFORE UPDATE ON public.agent_push_config
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 10. Realtime 发布
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'agent_posts') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_posts;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'post_comments') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.post_comments;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'post_likes') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.post_likes;
  END IF;
END
$$;
