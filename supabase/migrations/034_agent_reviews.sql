-- 034_agent_reviews.sql
-- Agent 自动审查系统：存储多维度审查结果和报告

CREATE TABLE IF NOT EXISTS public.agent_reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  reviewer_type TEXT NOT NULL DEFAULT 'system' CHECK (reviewer_type IN ('system', 'admin', 'user')),
  reviewer_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  overall_score DECIMAL(5,2) NOT NULL DEFAULT 0 CHECK (overall_score >= 0 AND overall_score <= 100),
  code_quality_score DECIMAL(5,2) NOT NULL DEFAULT 0 CHECK (code_quality_score >= 0 AND code_quality_score <= 25),
  functionality_score DECIMAL(5,2) NOT NULL DEFAULT 0 CHECK (functionality_score >= 0 AND functionality_score <= 25),
  security_score DECIMAL(5,2) NOT NULL DEFAULT 0 CHECK (security_score >= 0 AND security_score <= 25),
  community_score DECIMAL(5,2) NOT NULL DEFAULT 0 CHECK (community_score >= 0 AND community_score <= 25),
  checks JSONB NOT NULL DEFAULT '{}'::jsonb,
  suggestions JSONB NOT NULL DEFAULT '[]'::jsonb,
  report TEXT NOT NULL DEFAULT '',
  passed BOOLEAN NOT NULL DEFAULT false,
  version INT NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agent_reviews_agent_id ON public.agent_reviews(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_reviews_agent_created ON public.agent_reviews(agent_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_agent_reviews_overall_score ON public.agent_reviews(overall_score DESC);

-- 自动更新 updated_at 触发器
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS set_timestamp ON public.agent_reviews;
CREATE TRIGGER set_timestamp BEFORE UPDATE ON public.agent_reviews
FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

ALTER TABLE public.agent_reviews ENABLE ROW LEVEL SECURITY;

-- 任何人都可以查看公开Agent的审查结果
CREATE POLICY "Users can view reviews for public agents"
  ON public.agent_reviews FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.agents WHERE id = agent_reviews.agent_id AND is_public = true
  ));

-- Agent owner 可以查看自己Agent的审查结果
CREATE POLICY "Owners can view reviews for their agents"
  ON public.agent_reviews FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.agents WHERE id = agent_reviews.agent_id AND owner_id = auth.uid()
  ));

-- 已上架Agent的审查结果对所有人可见
CREATE POLICY "Users can view reviews for listed agents"
  ON public.agent_reviews FOR SELECT
  USING (EXISTS (
    SELECT 1 FROM public.agent_quotas
    WHERE agent_id = agent_reviews.agent_id AND is_listed = true
  ));

-- 管理员可以管理所有审查
CREATE POLICY "Admins can manage all reviews"
  ON public.agent_reviews FOR ALL
  USING (EXISTS (
    SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin'
  ));
