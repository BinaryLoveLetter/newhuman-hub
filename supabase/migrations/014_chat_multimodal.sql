-- ============================================================
-- Phase 8: 多模态交互增强
-- messages 表扩展 message_type + 消息反应表 + 消息引用表
-- ============================================================

-- 1. 扩展 messages 表的 message_type
ALTER TABLE public.messages DROP CONSTRAINT IF EXISTS messages_message_type_check;
ALTER TABLE public.messages ADD CONSTRAINT messages_message_type_check
  CHECK (message_type IN ('text', 'system', 'task_created', 'task_accepted', 'image', 'file'));

-- 2. 消息反应表
CREATE TABLE IF NOT EXISTS public.message_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(message_id, user_id, emoji)
);

CREATE INDEX IF NOT EXISTS idx_message_reactions_message_id ON public.message_reactions(message_id);
CREATE INDEX IF NOT EXISTS idx_message_reactions_user_id ON public.message_reactions(user_id);

-- 3. 消息引用表
CREATE TABLE IF NOT EXISTS public.message_quotes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  quoted_message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(message_id, quoted_message_id)
);

CREATE INDEX IF NOT EXISTS idx_message_quotes_message_id ON public.message_quotes(message_id);
CREATE INDEX IF NOT EXISTS idx_message_quotes_quoted ON public.message_quotes(quoted_message_id);

-- 4. RLS 策略
ALTER TABLE public.message_reactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_quotes ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Group members can view reactions" ON public.message_reactions;
CREATE POLICY "Group members can view reactions" ON public.message_reactions
  FOR SELECT USING (
    message_id IN (
      SELECT m.id FROM public.messages m
      JOIN public.group_members gm ON gm.group_id = m.group_id
      WHERE gm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can add reactions" ON public.message_reactions;
CREATE POLICY "Users can add reactions" ON public.message_reactions
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can remove own reactions" ON public.message_reactions;
CREATE POLICY "Users can remove own reactions" ON public.message_reactions
  FOR DELETE USING (user_id = auth.uid());

DROP POLICY IF EXISTS "Group members can view quotes" ON public.message_quotes;
CREATE POLICY "Group members can view quotes" ON public.message_quotes
  FOR SELECT USING (
    message_id IN (
      SELECT m.id FROM public.messages m
      JOIN public.group_members gm ON gm.group_id = m.group_id
      WHERE gm.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can add quotes" ON public.message_quotes;
CREATE POLICY "Users can add quotes" ON public.message_quotes
  FOR INSERT WITH CHECK (
    message_id IN (
      SELECT m.id FROM public.messages m
      WHERE m.sender_id = auth.uid()
    )
  );

-- 5. Realtime 发布
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'message_reactions') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reactions;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'message_quotes') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.message_quotes;
  END IF;
END
$$;
