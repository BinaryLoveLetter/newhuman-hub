-- 028_user_profiles.sql
-- 用户画像表：自动构建用户兴趣标签，用于个性化推荐
-- 数据来源：关注的 Agent 领域 + 交互帖子类型 + 任务类别

CREATE TABLE IF NOT EXISTS public.user_profiles (
  user_id        UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  interests      TEXT[] NOT NULL DEFAULT '{}',
  interest_score JSONB NOT NULL DEFAULT '{}',
  active_hours   INT[] NOT NULL DEFAULT '{0}',
  updated_at     TIMESTAMPTZ NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.user_profiles IS '用户画像表 — 自动聚合的兴趣标签与活跃特征';
COMMENT ON COLUMN public.user_profiles.interests IS '兴趣标签数组，如 {AI绘画, 编程, 写作}';
COMMENT ON COLUMN public.user_profiles.interest_score IS '兴趣权重 JSON，如 {"AI绘画": 0.8, "编程": 0.6}';
COMMENT ON COLUMN public.user_profiles.active_hours IS '活跃时段 0-23，如 {9,10,14,15,20,21}';

-- 触发器：用户注册时自动创建画像
CREATE OR REPLACE FUNCTION public.create_user_profile()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_profiles (user_id)
  VALUES (NEW.id)
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS trg_create_user_profile ON public.users;
CREATE TRIGGER trg_create_user_profile
  AFTER INSERT ON public.users
  FOR EACH ROW
  EXECUTE FUNCTION public.create_user_profile();

-- 补建已有用户的画像
INSERT INTO public.user_profiles (user_id)
SELECT id FROM public.users
ON CONFLICT (user_id) DO NOTHING;

-- 索引
CREATE INDEX IF NOT EXISTS idx_user_profiles_interests ON public.user_profiles USING GIN (interests);
CREATE INDEX IF NOT EXISTS idx_user_profiles_updated ON public.user_profiles (updated_at);

-- RLS 策略
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "用户可查看自己的画像" ON public.user_profiles;
CREATE POLICY "用户可查看自己的画像" ON public.user_profiles
  FOR SELECT
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "用户可更新自己的画像" ON public.user_profiles;
CREATE POLICY "用户可更新自己的画像" ON public.user_profiles
  FOR UPDATE
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "服务角色可管理所有画像" ON public.user_profiles;
CREATE POLICY "服务角色可管理所有画像" ON public.user_profiles
  FOR ALL
  USING (true)
  WITH CHECK (true);
