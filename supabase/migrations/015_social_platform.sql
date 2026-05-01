-- ============================================================
-- Phase 9A: 社交化改造 — 好友系统 + 私聊 + 已读 + 在线状态
-- ============================================================

-- 1. 用户好友关系表
CREATE TABLE IF NOT EXISTS public.friendships (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  requester_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  addressee_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'blocked')),
  message TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(requester_id, addressee_id),
  CHECK (requester_id != addressee_id)
);

CREATE INDEX IF NOT EXISTS idx_friendships_requester ON public.friendships(requester_id, status);
CREATE INDEX IF NOT EXISTS idx_friendships_addressee ON public.friendships(addressee_id, status);

-- 2. 扩展 groups 表支持私聊
ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS group_type TEXT NOT NULL DEFAULT 'group'
  CHECK (group_type IN ('group', 'dm'));

-- 3. 私聊映射表
CREATE TABLE IF NOT EXISTS public.direct_chats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user1_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  user2_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(user1_id, user2_id),
  CHECK (user1_id != user2_id)
);

CREATE INDEX IF NOT EXISTS idx_direct_chats_group ON public.direct_chats(group_id);
CREATE INDEX IF NOT EXISTS idx_direct_chats_user1 ON public.direct_chats(user1_id);
CREATE INDEX IF NOT EXISTS idx_direct_chats_user2 ON public.direct_chats(user2_id);

-- 4. 消息已读记录表
CREATE TABLE IF NOT EXISTS public.message_reads (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id UUID NOT NULL REFERENCES public.messages(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  read_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE(message_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_message_reads_user ON public.message_reads(user_id);
CREATE INDEX IF NOT EXISTS idx_message_reads_message ON public.message_reads(message_id);

-- 5. 用户在线状态表
CREATE TABLE IF NOT EXISTS public.user_presence (
  user_id UUID PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'offline' CHECK (status IN ('online', 'away', 'offline', 'busy')),
  last_seen TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. 扩展 notifications.type 支持社交类型
ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_type_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_type_check
  CHECK (type IN ('task', 'economy', 'store', 'system', 'social'));

-- 7. RLS 策略
ALTER TABLE public.friendships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.direct_chats ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.message_reads ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_presence ENABLE ROW LEVEL SECURITY;

-- friendships RLS
DROP POLICY IF EXISTS "Users can view own friendships" ON public.friendships;
CREATE POLICY "Users can view own friendships" ON public.friendships
  FOR SELECT USING (requester_id = auth.uid() OR addressee_id = auth.uid());

DROP POLICY IF EXISTS "Users can send friend requests" ON public.friendships;
CREATE POLICY "Users can send friend requests" ON public.friendships
  FOR INSERT WITH CHECK (requester_id = auth.uid());

DROP POLICY IF EXISTS "Users can update own friendships" ON public.friendships;
CREATE POLICY "Users can update own friendships" ON public.friendships
  FOR UPDATE USING (requester_id = auth.uid() OR addressee_id = auth.uid());

DROP POLICY IF EXISTS "Users can delete own friendships" ON public.friendships;
CREATE POLICY "Users can delete own friendships" ON public.friendships
  FOR DELETE USING (requester_id = auth.uid() OR addressee_id = auth.uid());

-- direct_chats RLS
DROP POLICY IF EXISTS "Users can view own DMs" ON public.direct_chats;
CREATE POLICY "Users can view own DMs" ON public.direct_chats
  FOR SELECT USING (user1_id = auth.uid() OR user2_id = auth.uid());

DROP POLICY IF EXISTS "Users can create DMs" ON public.direct_chats;
CREATE POLICY "Users can create DMs" ON public.direct_chats
  FOR INSERT WITH CHECK (user1_id = auth.uid() OR user2_id = auth.uid());

-- message_reads RLS
DROP POLICY IF EXISTS "Users can view reads for own messages" ON public.message_reads;
CREATE POLICY "Users can view reads for own messages" ON public.message_reads
  FOR SELECT USING (
    user_id = auth.uid()
    OR message_id IN (
      SELECT m.id FROM public.messages m WHERE m.sender_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "Users can mark messages as read" ON public.message_reads;
CREATE POLICY "Users can mark messages as read" ON public.message_reads
  FOR INSERT WITH CHECK (user_id = auth.uid());

-- user_presence RLS
DROP POLICY IF EXISTS "Anyone can view presence" ON public.user_presence;
CREATE POLICY "Anyone can view presence" ON public.user_presence
  FOR SELECT USING (true);

DROP POLICY IF EXISTS "Users can update own presence" ON public.user_presence;
CREATE POLICY "Users can update own presence" ON public.user_presence
  FOR INSERT WITH CHECK (user_id = auth.uid());

DROP POLICY IF EXISTS "Users can update own presence status" ON public.user_presence;
CREATE POLICY "Users can update own presence status" ON public.user_presence
  FOR UPDATE USING (user_id = auth.uid());

-- 8. 触发器：friendships updated_at
DROP TRIGGER IF EXISTS update_friendships_updated_at ON public.friendships;
CREATE TRIGGER update_friendships_updated_at
  BEFORE UPDATE ON public.friendships
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- 9. 触发器：新用户自动创建 presence 记录
CREATE OR REPLACE FUNCTION public.init_user_presence()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.user_presence (user_id, status, last_seen)
  VALUES (NEW.id, 'offline', now())
  ON CONFLICT (user_id) DO NOTHING;
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS on_user_created_presence ON public.users;
CREATE TRIGGER on_user_created_presence
  AFTER INSERT ON public.users
  FOR EACH ROW EXECUTE FUNCTION public.init_user_presence();

-- 10. Realtime 发布
DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'friendships') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.friendships;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'message_reads') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.message_reads;
  END IF;
END
$$;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_publication_tables WHERE pubname = 'supabase_realtime' AND tablename = 'user_presence') THEN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.user_presence;
  END IF;
END
$$;
