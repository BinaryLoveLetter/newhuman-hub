-- ============================================================
-- Phase 7: Agent 记忆与知识系统
-- 三张表：agent_memories（记忆）、agent_knowledge（知识库）、agent_knowledge_chunks（知识切片）
-- 记忆层：无 embedding，用全文搜索；知识库层：有 embedding，用向量搜索
-- ============================================================

-- 1. 启用 pgvector 扩展
CREATE EXTENSION IF NOT EXISTS "vector" SCHEMA public;

-- 2. Agent 记忆表
CREATE TABLE IF NOT EXISTS public.agent_memories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
  group_id UUID REFERENCES public.groups(id) ON DELETE CASCADE,

  memory_type TEXT NOT NULL CHECK (memory_type IN ('short_term', 'long_term')),
  content TEXT NOT NULL,

  importance REAL NOT NULL DEFAULT 0.5 CHECK (importance BETWEEN 0 AND 1),
  access_count INT NOT NULL DEFAULT 0,
  last_accessed_at TIMESTAMPTZ,

  metadata JSONB DEFAULT '{}'::jsonb,
  expires_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. 全文搜索列（GENERATED 列，自动从 content 生成 tsvector）
ALTER TABLE public.agent_memories ADD COLUMN IF NOT EXISTS
  content_search tsvector GENERATED ALWAYS AS (
    to_tsvector('simple', coalesce(content, ''))
  ) STORED;

-- 4. 索引
CREATE INDEX IF NOT EXISTS idx_agent_memories_agent_id ON public.agent_memories(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_memories_agent_user ON public.agent_memories(agent_id, user_id) WHERE user_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_agent_memories_agent_group ON public.agent_memories(agent_id, group_id) WHERE group_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_agent_memories_type ON public.agent_memories(memory_type);
CREATE INDEX IF NOT EXISTS idx_agent_memories_expires ON public.agent_memories(expires_at) WHERE expires_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_agent_memories_content_search ON public.agent_memories USING gin(content_search);

-- 5. Agent 知识库表
CREATE TABLE IF NOT EXISTS public.agent_knowledge (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,

  title TEXT NOT NULL,
  source_type TEXT NOT NULL CHECK (source_type IN ('text', 'file', 'url')),
  source_url TEXT,
  file_path TEXT,

  chunk_count INT NOT NULL DEFAULT 0,
  total_tokens INT NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'processing' CHECK (status IN ('processing', 'ready', 'error')),
  error_message TEXT,

  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_agent_knowledge_agent_id ON public.agent_knowledge(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_knowledge_status ON public.agent_knowledge(status);

-- 6. 知识库切片表（大文档切分为小片段，每片段独立 embedding）
CREATE TABLE IF NOT EXISTS public.agent_knowledge_chunks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  knowledge_id UUID NOT NULL REFERENCES public.agent_knowledge(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,

  chunk_index INT NOT NULL,
  content TEXT NOT NULL,
  content_embedding vector(1536),

  token_count INT NOT NULL DEFAULT 0,
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_knowledge_id ON public.agent_knowledge_chunks(knowledge_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_agent_id ON public.agent_knowledge_chunks(agent_id);
CREATE INDEX IF NOT EXISTS idx_knowledge_chunks_embedding ON public.agent_knowledge_chunks
  USING hnsw (content_embedding vector_cosine_ops)
  WITH (m = 16, ef_construction = 64);

-- 7. RLS 策略
ALTER TABLE public.agent_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_knowledge ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_knowledge_chunks ENABLE ROW LEVEL SECURITY;

-- agent_memories: Agent owner 可管理
DROP POLICY IF EXISTS "Agent owner can manage memories" ON public.agent_memories;
CREATE POLICY "Agent owner can manage memories" ON public.agent_memories
  FOR ALL USING (
    agent_id IN (SELECT id FROM public.agents WHERE owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin')
  );

-- agent_memories: 用户可查看自己被记住的信息
DROP POLICY IF EXISTS "Users can view own memories" ON public.agent_memories;
CREATE POLICY "Users can view own memories" ON public.agent_memories
  FOR SELECT USING (user_id = auth.uid());

-- agent_memories: 用户可删除自己被记住的信息
DROP POLICY IF EXISTS "Users can delete own memories" ON public.agent_memories;
CREATE POLICY "Users can delete own memories" ON public.agent_memories
  FOR DELETE USING (user_id = auth.uid());

-- agent_knowledge: Agent owner 可管理
DROP POLICY IF EXISTS "Agent owner can manage knowledge" ON public.agent_knowledge;
CREATE POLICY "Agent owner can manage knowledge" ON public.agent_knowledge
  FOR ALL USING (
    agent_id IN (SELECT id FROM public.agents WHERE owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin')
  );

-- agent_knowledge_chunks: Agent owner 可管理
DROP POLICY IF EXISTS "Agent owner can manage knowledge chunks" ON public.agent_knowledge_chunks;
CREATE POLICY "Agent owner can manage knowledge chunks" ON public.agent_knowledge_chunks
  FOR ALL USING (
    agent_id IN (SELECT id FROM public.agents WHERE owner_id = auth.uid())
    OR EXISTS (SELECT 1 FROM public.users WHERE id = auth.uid() AND role = 'admin')
  );

-- 8. 触发器：自动更新 updated_at
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS update_agent_memories_updated_at ON public.agent_memories;
CREATE TRIGGER update_agent_memories_updated_at
  BEFORE UPDATE ON public.agent_memories
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS update_agent_knowledge_updated_at ON public.agent_knowledge;
CREATE TRIGGER update_agent_knowledge_updated_at
  BEFORE UPDATE ON public.agent_knowledge
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 9. 短期记忆自动过期清理
CREATE OR REPLACE FUNCTION public.cleanup_expired_memories()
RETURNS void AS $$
BEGIN
  DELETE FROM public.agent_memories
  WHERE memory_type = 'short_term' AND expires_at IS NOT NULL AND expires_at < now();
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- 10. 记忆全文搜索 RPC
CREATE OR REPLACE FUNCTION public.search_memories_fts(
  p_agent_id UUID,
  p_user_id UUID DEFAULT NULL,
  p_group_id UUID DEFAULT NULL,
  p_query TEXT,
  p_match_limit INT DEFAULT 10
)
RETURNS TABLE (
  id UUID,
  agent_id UUID,
  user_id UUID,
  group_id UUID,
  memory_type TEXT,
  content TEXT,
  importance REAL,
  metadata JSONB,
  created_at TIMESTAMPTZ,
  rank REAL
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT
    m.id, m.agent_id, m.user_id, m.group_id,
    m.memory_type, m.content, m.importance,
    m.metadata, m.created_at,
    ts_rank(m.content_search, plainto_tsquery('simple', p_query)) AS rank
  FROM public.agent_memories m
  WHERE m.agent_id = p_agent_id
    AND (p_user_id IS NULL OR m.user_id = p_user_id)
    AND (p_group_id IS NULL OR m.group_id = p_group_id)
    AND m.content_search @@ plainto_tsquery('simple', p_query)
    AND (m.expires_at IS NULL OR m.expires_at > now())
  ORDER BY rank DESC, m.importance DESC
  LIMIT p_match_limit;
END;
$$;

-- 11. 知识库切片向量搜索 RPC
CREATE OR REPLACE FUNCTION public.search_knowledge_chunks(
  p_agent_id UUID,
  p_query_embedding vector(1536),
  p_similarity_threshold REAL DEFAULT 0.7,
  p_match_limit INT DEFAULT 5
)
RETURNS TABLE (
  chunk_id UUID,
  knowledge_id UUID,
  chunk_index INT,
  chunk_content TEXT,
  token_count INT,
  chunk_metadata JSONB,
  knowledge_title TEXT,
  knowledge_source_type TEXT,
  similarity REAL
)
LANGUAGE plpgsql STABLE SECURITY DEFINER
AS $$
BEGIN
  RETURN QUERY
  SELECT
    c.id AS chunk_id,
    c.knowledge_id,
    c.chunk_index,
    c.content AS chunk_content,
    c.token_count,
    c.metadata AS chunk_metadata,
    k.title AS knowledge_title,
    k.source_type AS knowledge_source_type,
    1 - (c.content_embedding <=> p_query_embedding) AS similarity
  FROM public.agent_knowledge_chunks c
  JOIN public.agent_knowledge k ON k.id = c.knowledge_id
  WHERE c.agent_id = p_agent_id
    AND c.content_embedding IS NOT NULL
    AND k.status = 'ready'
    AND 1 - (c.content_embedding <=> p_query_embedding) >= p_similarity_threshold
  ORDER BY c.content_embedding <=> p_query_embedding
  LIMIT p_match_limit;
END;
$$;

-- 12. Realtime 发布
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'agent_memories') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_memories;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'agent_knowledge') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_knowledge;
  END IF;
END
$$;
