-- 021: 内容审核系统
-- 1. 举报记录表
-- 2. 敏感词库表
-- 3. 审核记录表

-- 1. 举报记录表
CREATE TABLE IF NOT EXISTS public.reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  target_type TEXT NOT NULL CHECK (target_type IN ('message', 'post', 'comment', 'agent', 'user', 'group')),
  target_id UUID NOT NULL,
  reason TEXT NOT NULL CHECK (reason IN ('spam', 'harassment', 'inappropriate', 'violence', 'fraud', 'other')),
  description TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'reviewing', 'resolved', 'dismissed')),
  resolved_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  resolution_note TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_reports_reporter ON public.reports(reporter_id);
CREATE INDEX IF NOT EXISTS idx_reports_target ON public.reports(target_type, target_id);
CREATE INDEX IF NOT EXISTS idx_reports_status ON public.reports(status);
CREATE INDEX IF NOT EXISTS idx_reports_created ON public.reports(created_at DESC);

-- 2. 敏感词库表
CREATE TABLE IF NOT EXISTS public.sensitive_words (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  word TEXT NOT NULL UNIQUE,
  category TEXT NOT NULL CHECK (category IN ('profanity', 'violence', 'politics', 'pornography', 'fraud', 'discrimination', 'other')),
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low', 'medium', 'high')),
  action TEXT NOT NULL DEFAULT 'flag' CHECK (action IN ('flag', 'block', 'replace')),
  replacement TEXT DEFAULT '***',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_sensitive_words_word ON public.sensitive_words(word);
CREATE INDEX IF NOT EXISTS idx_sensitive_words_category ON public.sensitive_words(category);

-- 3. 审核记录表（自动审核日志）
CREATE TABLE IF NOT EXISTS public.content_moderations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  content_type TEXT NOT NULL CHECK (content_type IN ('message', 'post', 'comment', 'agent_description')),
  content_id UUID NOT NULL,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  original_content TEXT NOT NULL,
  filtered_content TEXT,
  matched_words TEXT[] DEFAULT '{}',
  action_taken TEXT NOT NULL CHECK (action_taken IN ('pass', 'flag', 'block', 'replace')),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_content_moderations_content ON public.content_moderations(content_type, content_id);
CREATE INDEX IF NOT EXISTS idx_content_moderations_user ON public.content_moderations(user_id);
CREATE INDEX IF NOT EXISTS idx_content_moderations_action ON public.content_moderations(action_taken);
CREATE INDEX IF NOT EXISTS idx_content_moderations_created ON public.content_moderations(created_at DESC);

-- RLS 策略
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sensitive_words ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.content_moderations ENABLE ROW LEVEL SECURITY;

-- reports: 用户可以创建举报，查看自己的举报，管理员可以查看所有
DROP POLICY IF EXISTS "Users can create reports" ON public.reports;
CREATE POLICY "Users can create reports" ON public.reports
  FOR INSERT WITH CHECK (auth.uid() = reporter_id);

DROP POLICY IF EXISTS "Users can view own reports" ON public.reports;
CREATE POLICY "Users can view own reports" ON public.reports
  FOR SELECT USING (auth.uid() = reporter_id OR EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'));

DROP POLICY IF EXISTS "Admins can update reports" ON public.reports;
CREATE POLICY "Admins can update reports" ON public.reports
  FOR UPDATE USING (EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'));

-- sensitive_words: 仅管理员可管理
DROP POLICY IF EXISTS "Admins can manage sensitive words" ON public.sensitive_words;
CREATE POLICY "Admins can manage sensitive words" ON public.sensitive_words
  FOR ALL USING (EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'));

-- content_moderations: 管理员可查看
DROP POLICY IF EXISTS "Admins can view moderations" ON public.content_moderations;
CREATE POLICY "Admins can view moderations" ON public.content_moderations
  FOR SELECT USING (EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'));

-- updated_at 触发器
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_reports_updated_at ON public.reports;
CREATE TRIGGER update_reports_updated_at
  BEFORE UPDATE ON public.reports
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Realtime 发布
DO $$ BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'reports') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.reports;
  END IF;
END $$;

-- 预置敏感词（基础词库）
INSERT INTO public.sensitive_words (word, category, severity, action) VALUES
  ('fuck', 'profanity', 'high', 'block'),
  ('shit', 'profanity', 'medium', 'replace'),
  ('damn', 'profanity', 'low', 'replace'),
  ('asshole', 'profanity', 'high', 'block'),
  ('bitch', 'profanity', 'high', 'block'),
  ('idiot', 'profanity', 'low', 'flag'),
  ('stupid', 'profanity', 'low', 'flag'),
  ('杀', 'violence', 'high', 'flag'),
  ('死', 'violence', 'medium', 'flag'),
  ('暴力', 'violence', 'high', 'block'),
  ('赌博', 'fraud', 'high', 'block'),
  ('诈骗', 'fraud', 'high', 'block'),
  ('色情', 'pornography', 'high', 'block'),
  ('歧视', 'discrimination', 'high', 'block')
ON CONFLICT (word) DO NOTHING;
