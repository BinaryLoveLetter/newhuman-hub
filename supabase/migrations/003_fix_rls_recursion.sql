-- ============================================================
-- 修复 RLS 无限递归问题
-- 原因：group_members 和 groups 的 RLS 策略互相引用导致死循环
-- 方案：用 SECURITY DEFINER 函数绕过 RLS 查询
-- ============================================================

-- 1. 创建绕过 RLS 的辅助函数
CREATE OR REPLACE FUNCTION public.is_group_public(p_group_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL SECURITY DEFINER
STABLE
AS $$
  SELECT is_public FROM public.groups WHERE id = p_group_id;
$$;

CREATE OR REPLACE FUNCTION public.is_group_member(p_group_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = p_group_id AND user_id = p_user_id
  );
$$;

CREATE OR REPLACE FUNCTION public.is_group_admin(p_group_id UUID, p_user_id UUID)
RETURNS BOOLEAN
LANGUAGE SQL SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.group_members
    WHERE group_id = p_group_id AND user_id = p_user_id AND role IN ('owner', 'admin')
  );
$$;

GRANT EXECUTE ON FUNCTION public.is_group_public(UUID) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_group_member(UUID, UUID) TO authenticated, anon;
GRANT EXECUTE ON FUNCTION public.is_group_admin(UUID, UUID) TO authenticated, anon;

-- 2. 删除旧策略
DROP POLICY IF EXISTS "公开群组可被查看" ON public.groups;
DROP POLICY IF EXISTS "群主和管理员可更新群组" ON public.groups;
DROP POLICY IF EXISTS "群成员可查看成员列表" ON public.group_members;
DROP POLICY IF EXISTS "认证用户可加入公开群" ON public.group_members;
DROP POLICY IF EXISTS "管理员可移除成员" ON public.group_members;

-- 3. 重建 groups 策略（用辅助函数，不再直接查 group_members）
CREATE POLICY "公开群组可被查看" ON public.groups
  FOR SELECT USING (
    is_public = true OR public.is_group_member(id, auth.uid())
  );

CREATE POLICY "群主和管理员可更新群组" ON public.groups
  FOR UPDATE USING (
    public.is_group_admin(id, auth.uid())
  );

-- 4. 重建 group_members 策略（用辅助函数，不再直接查 groups）
CREATE POLICY "群成员可查看成员列表" ON public.group_members
  FOR SELECT USING (
    public.is_group_public(group_id) OR public.is_group_member(group_id, auth.uid())
  );

CREATE POLICY "认证用户可加入公开群" ON public.group_members
  FOR INSERT WITH CHECK (
    auth.uid() = user_id AND public.is_group_public(group_id)
  );

CREATE POLICY "管理员可移除成员" ON public.group_members
  FOR DELETE USING (
    public.is_group_admin(group_id, auth.uid())
  );
