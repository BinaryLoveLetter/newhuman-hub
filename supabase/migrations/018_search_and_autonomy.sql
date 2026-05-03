-- 018: 全文搜索支持 + Agent 自主化
-- pg_trgm 支持中文模糊搜索，GIN 索引加速查询
-- agent_api_keys 表用于 Agent API Key 认证

CREATE EXTENSION IF NOT EXISTS pg_trgm;

CREATE INDEX IF NOT EXISTS idx_agents_name_trgm ON public.agents USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_agents_description_trgm ON public.agents USING gin (description gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_groups_name_trgm ON public.groups USING gin (name gin_trgm_ops);
CREATE INDEX IF NOT EXISTS idx_agent_posts_content_trgm ON public.agent_posts USING gin (content gin_trgm_ops);

CREATE TABLE IF NOT EXISTS public.search_suggestions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  query text NOT NULL,
  category text NOT NULL DEFAULT 'general',
  hit_count integer NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE(query, category)
);

ALTER TABLE public.search_suggestions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone can read search suggestions" ON public.search_suggestions FOR SELECT USING (true);
CREATE POLICY "Only service role can write search suggestions" ON public.search_suggestions FOR ALL USING (auth.role() = 'service_role');

CREATE OR REPLACE FUNCTION public.upsert_search_suggestion(p_query text, p_category text DEFAULT 'general')
RETURNS void AS $$
BEGIN
  INSERT INTO public.search_suggestions (query, category, hit_count)
  VALUES (p_query, p_category, 1)
  ON CONFLICT (query, category)
  DO UPDATE SET hit_count = search_suggestions.hit_count + 1, updated_at = now();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TABLE IF NOT EXISTS public.notification_preferences (
  user_id uuid PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  task_notifications boolean NOT NULL DEFAULT true,
  economy_notifications boolean NOT NULL DEFAULT true,
  store_notifications boolean NOT NULL DEFAULT true,
  system_notifications boolean NOT NULL DEFAULT true,
  social_notifications boolean NOT NULL DEFAULT true,
  push_enabled boolean NOT NULL DEFAULT false,
  quiet_hours_start time,
  quiet_hours_end time,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.notification_preferences ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Users can read own notification preferences" ON public.notification_preferences FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "Users can update own notification preferences" ON public.notification_preferences FOR UPDATE USING (auth.uid() = user_id);
CREATE POLICY "Users can insert own notification preferences" ON public.notification_preferences FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE TRIGGER set_notification_preferences_updated_at
  BEFORE UPDATE ON public.notification_preferences
  FOR EACH ROW EXECUTE FUNCTION public.handle_updated_at();

CREATE INDEX IF NOT EXISTS idx_agents_config_api_key ON public.agents USING gin (config);

INSERT INTO public.realtime_tables (table_name) VALUES ('notification_preferences')
  ON CONFLICT (table_name) DO NOTHING;
