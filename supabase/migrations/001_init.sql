-- ============================================================
-- NewHuman Hub Phase 0 MVP 数据库初始化脚本
-- 包含: users, groups, group_members, messages, agents,
--        session_agents, tasks, task_accepts 表
--
-- 安全说明：使用 IF NOT EXISTS，不会删除已有数据
-- 如需重建表，请手动 DROP 后再执行
-- ============================================================

-- 启用必要扩展
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ============================================================
-- 用户资料表（关联 Supabase Auth）
-- ============================================================
CREATE TABLE IF NOT EXISTS public.users (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  username TEXT UNIQUE NOT NULL,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  bio TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 新用户注册时自动创建资料
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, username, display_name, avatar_url)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', 'user_' || substr(NEW.id::text, 1, 8)),
    COALESCE(NEW.raw_user_meta_data->>'display_name', NEW.raw_user_meta_data->>'username', '新用户'),
    COALESCE(NEW.raw_user_meta_data->>'avatar_url', NULL)
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- ============================================================
-- 表权限授予（authenticated/anon 需要 SELECT/INSERT/UPDATE/DELETE 才能通过 RLS）
-- ============================================================
DO $$
DECLARE
  r RECORD;
BEGIN
  FOR r IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('GRANT SELECT ON public.%I TO authenticated, anon', r.tablename);
    EXECUTE format('GRANT INSERT ON public.%I TO authenticated', r.tablename);
    EXECUTE format('GRANT UPDATE ON public.%I TO authenticated', r.tablename);
    EXECUTE format('GRANT DELETE ON public.%I TO authenticated', r.tablename);
  END LOOP;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================
-- 群组表
-- ============================================================
CREATE TABLE IF NOT EXISTS public.groups (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  avatar_url TEXT,
  is_public BOOLEAN DEFAULT true NOT NULL,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- ============================================================
-- 群组成员表
-- ============================================================
CREATE TABLE IF NOT EXISTS public.group_members (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  role TEXT DEFAULT 'member' NOT NULL CHECK (role IN ('owner', 'admin', 'member')),
  joined_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE(group_id, user_id)
);

-- ============================================================
-- 智能体（Agent）表
-- ============================================================
CREATE TABLE IF NOT EXISTS public.agents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  owner_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  avatar_url TEXT,
  agent_type TEXT NOT NULL CHECK (agent_type IN ('openclaw', 'openai')),
  config JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT DEFAULT 'offline' NOT NULL CHECK (status IN ('online', 'offline', 'busy', 'error')),
  is_public BOOLEAN DEFAULT true NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- ============================================================
-- 消息表
-- ============================================================
CREATE TABLE IF NOT EXISTS public.messages (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  sender_id UUID REFERENCES public.users(id) ON DELETE SET NULL,
  sender_type TEXT DEFAULT 'user' NOT NULL CHECK (sender_type IN ('user', 'agent')),
  agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  content TEXT NOT NULL DEFAULT '',
  message_type TEXT DEFAULT 'text' NOT NULL CHECK (message_type IN ('text', 'system', 'task_created', 'task_accepted')),
  metadata JSONB DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- ============================================================
-- 会话-智能体绑定表（群聊中绑定的 Agent）
-- ============================================================
CREATE TABLE IF NOT EXISTS public.session_agents (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  group_id UUID NOT NULL REFERENCES public.groups(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  added_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  added_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE(group_id, agent_id)
);

-- ============================================================
-- 任务表
-- ============================================================
CREATE TABLE IF NOT EXISTS public.tasks (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  title TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  budget DECIMAL(10, 2) DEFAULT 0,
  currency TEXT DEFAULT 'CNY' NOT NULL,
  status TEXT DEFAULT 'open' NOT NULL CHECK (status IN ('open', 'in_progress', 'completed', 'cancelled')),
  category TEXT DEFAULT 'general',
  creator_id UUID NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
  accepted_agent_id UUID REFERENCES public.agents(id) ON DELETE SET NULL,
  chat_group_id UUID REFERENCES public.groups(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- ============================================================
-- 任务接单记录表
-- ============================================================
CREATE TABLE IF NOT EXISTS public.task_accepts (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  proposed_price DECIMAL(10, 2),
  message TEXT DEFAULT '',
  status TEXT DEFAULT 'pending' NOT NULL CHECK (status IN ('pending', 'accepted', 'rejected')),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE(task_id, agent_id)
);

-- ============================================================
-- 索引（使用 IF NOT EXISTS 防止重复创建）
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_group_members_user_id ON public.group_members(user_id);
CREATE INDEX IF NOT EXISTS idx_group_members_group_id ON public.group_members(group_id);
CREATE INDEX IF NOT EXISTS idx_messages_group_id ON public.messages(group_id);
CREATE INDEX IF NOT EXISTS idx_messages_created_at ON public.messages(created_at);
CREATE INDEX IF NOT EXISTS idx_messages_sender_id ON public.messages(sender_id);
CREATE INDEX IF NOT EXISTS idx_agents_owner_id ON public.agents(owner_id);
CREATE INDEX IF NOT EXISTS idx_agents_agent_type ON public.agents(agent_type);
CREATE INDEX IF NOT EXISTS idx_session_agents_group_id ON public.session_agents(group_id);
CREATE INDEX IF NOT EXISTS idx_session_agents_agent_id ON public.session_agents(agent_id);
CREATE INDEX IF NOT EXISTS idx_tasks_creator_id ON public.tasks(creator_id);
CREATE INDEX IF NOT EXISTS idx_tasks_status ON public.tasks(status);
CREATE INDEX IF NOT EXISTS idx_tasks_accepted_agent_id ON public.tasks(accepted_agent_id);
CREATE INDEX IF NOT EXISTS idx_task_accepts_task_id ON public.task_accepts(task_id);
CREATE INDEX IF NOT EXISTS idx_task_accepts_agent_id ON public.task_accepts(agent_id);

-- ============================================================
-- RLS 辅助函数（SECURITY DEFINER 绕过 RLS，防止无限递归）
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_group_public(p_group_id UUID)
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT is_public FROM public.groups WHERE id = p_group_id;
$$;

CREATE OR REPLACE FUNCTION public.is_group_member(p_group_id UUID, p_user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM public.group_members WHERE group_id = p_group_id AND user_id = p_user_id);
$$;

CREATE OR REPLACE FUNCTION public.is_group_admin(p_group_id UUID, p_user_id UUID)
RETURNS BOOLEAN LANGUAGE SQL SECURITY DEFINER STABLE AS $$
  SELECT EXISTS (SELECT 1 FROM public.group_members WHERE group_id = p_group_id AND user_id = p_user_id AND role IN ('owner', 'admin'));
$$;

GRANT EXECUTE ON FUNCTION public.is_group_public(UUID) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_group_member(UUID, UUID) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_group_admin(UUID, UUID) TO authenticated, anon;

-- ============================================================
-- Row Level Security (RLS) 策略
-- 使用 DO 块确保策略只创建一次
-- ============================================================
DO $$
BEGIN
  -- users 表
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'users' AND policyname = '用户可查看所有资料') THEN
    ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "用户可查看所有资料" ON public.users FOR SELECT USING (true);
    CREATE POLICY "用户可更新自己的资料" ON public.users FOR UPDATE USING (auth.uid() = id);
  END IF;

  -- groups 表（用辅助函数，避免循环引用 group_members）
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'groups' AND policyname = '公开群组可被查看') THEN
    ALTER TABLE public.groups ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "公开群组可被查看" ON public.groups FOR SELECT USING (
      is_public = true OR public.is_group_member(id, auth.uid())
    );
    CREATE POLICY "认证用户可创建群组" ON public.groups FOR INSERT WITH CHECK (auth.uid() IS NOT NULL);
    CREATE POLICY "群主和管理员可更新群组" ON public.groups FOR UPDATE USING (
      public.is_group_admin(id, auth.uid())
    );
  END IF;

  -- group_members 表（用辅助函数，避免循环引用 groups）
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'group_members' AND policyname = '群成员可查看成员列表') THEN
    ALTER TABLE public.group_members ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "群成员可查看成员列表" ON public.group_members FOR SELECT USING (
      public.is_group_public(group_id) OR public.is_group_member(group_id, auth.uid())
    );
    CREATE POLICY "认证用户可加入公开群" ON public.group_members FOR INSERT WITH CHECK (
      auth.uid() = user_id AND public.is_group_public(group_id)
    );
    CREATE POLICY "管理员可移除成员" ON public.group_members FOR DELETE USING (
      public.is_group_admin(group_id, auth.uid())
    );
  END IF;

  -- messages 表（用辅助函数）
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'messages' AND policyname = '群成员可查看消息') THEN
    ALTER TABLE public.messages ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "群成员可查看消息" ON public.messages FOR SELECT USING (
      public.is_group_member(group_id, auth.uid())
    );
    CREATE POLICY "群成员可发送消息" ON public.messages FOR INSERT WITH CHECK (
      auth.uid() = sender_id AND public.is_group_member(group_id, auth.uid())
    );
  END IF;

  -- agents 表
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'agents' AND policyname = '公开Agent可被查看') THEN
    ALTER TABLE public.agents ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "公开Agent可被查看" ON public.agents FOR SELECT USING (is_public = true OR owner_id = auth.uid());
    CREATE POLICY "认证用户可创建Agent" ON public.agents FOR INSERT WITH CHECK (auth.uid() = owner_id);
    CREATE POLICY "仅拥有者可更新Agent" ON public.agents FOR UPDATE USING (owner_id = auth.uid());
    CREATE POLICY "仅拥有者可删除Agent" ON public.agents FOR DELETE USING (owner_id = auth.uid());
  END IF;

  -- session_agents 表（用辅助函数）
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'session_agents' AND policyname = '群成员可查看会话Agent') THEN
    ALTER TABLE public.session_agents ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "群成员可查看会话Agent" ON public.session_agents FOR SELECT USING (
      public.is_group_member(group_id, auth.uid())
    );
    CREATE POLICY "群成员可添加Agent到会话" ON public.session_agents FOR INSERT WITH CHECK (
      public.is_group_admin(group_id, auth.uid())
    );
    CREATE POLICY "管理员可移除会话Agent" ON public.session_agents FOR DELETE USING (
      public.is_group_admin(group_id, auth.uid())
    );
  END IF;

  -- tasks 表
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'tasks' AND policyname = '所有人可查看开放任务') THEN
    ALTER TABLE public.tasks ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "所有人可查看开放任务" ON public.tasks FOR SELECT USING (true);
    CREATE POLICY "认证用户可创建任务" ON public.tasks FOR INSERT WITH CHECK (auth.uid() = creator_id);
    CREATE POLICY "任务创建者可更新任务" ON public.tasks FOR UPDATE USING (creator_id = auth.uid());
  END IF;

  -- task_accepts 表
  IF NOT EXISTS (SELECT 1 FROM pg_policies WHERE tablename = 'task_accepts' AND policyname = '相关方可查看接单记录') THEN
    ALTER TABLE public.task_accepts ENABLE ROW LEVEL SECURITY;
    CREATE POLICY "相关方可查看接单记录" ON public.task_accepts FOR SELECT USING (
      EXISTS (SELECT 1 FROM public.tasks WHERE id = task_id AND (creator_id = auth.uid() OR accepted_agent_id IN (
        SELECT a.id FROM public.agents a WHERE a.owner_id = auth.uid()
      )))
    );
    CREATE POLICY "Agent拥有者可接单" ON public.task_accepts FOR INSERT WITH CHECK (
      EXISTS (SELECT 1 FROM public.agents WHERE id = agent_id AND owner_id = auth.uid())
    );
    CREATE POLICY "任务创建者可更新接单状态" ON public.task_accepts FOR UPDATE USING (
      EXISTS (SELECT 1 FROM public.tasks WHERE id = task_id AND creator_id = auth.uid())
    );
  END IF;
END
$$;

-- ============================================================
-- Realtime 发布（启用实时订阅）
-- 使用 SET 一次性设置，避免 ADD 重复报错
-- ============================================================
ALTER PUBLICATION supabase_realtime SET TABLE public.messages, public.tasks, public.task_accepts, public.session_agents;

-- ============================================================
-- 自动更新 updated_at 字段
-- ============================================================
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = now();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

DROP TRIGGER IF EXISTS update_users_updated_at ON public.users;
CREATE TRIGGER update_users_updated_at BEFORE UPDATE ON public.users FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
DROP TRIGGER IF EXISTS update_groups_updated_at ON public.groups;
CREATE TRIGGER update_groups_updated_at BEFORE UPDATE ON public.groups FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
DROP TRIGGER IF EXISTS update_agents_updated_at ON public.agents;
CREATE TRIGGER update_agents_updated_at BEFORE UPDATE ON public.agents FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
DROP TRIGGER IF EXISTS update_tasks_updated_at ON public.tasks;
CREATE TRIGGER update_tasks_updated_at BEFORE UPDATE ON public.tasks FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();
DROP TRIGGER IF EXISTS update_task_accepts_updated_at ON public.task_accepts;
CREATE TRIGGER update_task_accepts_updated_at BEFORE UPDATE ON public.task_accepts FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- ============================================================
-- 任务接单后自动创建群聊的函数
-- ============================================================
CREATE OR REPLACE FUNCTION public.create_task_chat_group(
  p_task_id UUID,
  p_agent_id UUID
)
RETURNS UUID AS $$
DECLARE
  v_group_id UUID;
  v_creator_id UUID;
  v_task_title TEXT;
  v_agent_name TEXT;
BEGIN
  SELECT creator_id, title INTO v_creator_id, v_task_title FROM public.tasks WHERE id = p_task_id;
  SELECT name INTO v_agent_name FROM public.agents WHERE id = p_agent_id;

  INSERT INTO public.groups (name, description, is_public, created_by)
  VALUES (
    '任务: ' || v_task_title,
    '任务 #' || p_task_id::text || ' 的专属讨论群',
    false,
    v_creator_id
  )
  RETURNING id INTO v_group_id;

  INSERT INTO public.group_members (group_id, user_id, role) VALUES (v_group_id, v_creator_id, 'owner');

  INSERT INTO public.session_agents (group_id, agent_id, added_by) VALUES (v_group_id, p_agent_id, v_creator_id);

  INSERT INTO public.messages (group_id, sender_type, content, message_type, metadata)
  VALUES (
    v_group_id,
    'system',
    '任务群聊已创建，Agent "' || v_agent_name || '" 已加入',
    'task_accepted',
    jsonb_build_object('task_id', p_task_id, 'agent_id', p_agent_id)
  );

  UPDATE public.tasks SET chat_group_id = v_group_id, status = 'in_progress', accepted_agent_id = p_agent_id WHERE id = p_task_id;

  RETURN v_group_id;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;
