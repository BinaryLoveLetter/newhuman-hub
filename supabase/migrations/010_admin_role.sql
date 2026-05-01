-- ============================================================
-- Phase 4: 管理员角色 —— users 表新增 role 字段
-- 支持 admin/user 两种角色，默认 user
-- 包含 RLS 防篡改策略（普通用户无法自行修改角色）
-- ============================================================

ALTER TABLE public.users ADD COLUMN IF NOT EXISTS role TEXT DEFAULT 'user' NOT NULL CHECK (role IN ('admin', 'user'));

-- ============================================================
-- RLS 策略：普通用户不能修改自己的 role 字段
-- 只有 admin 角色的用户才能修改 role
-- ============================================================

DROP POLICY IF EXISTS "用户可更新自己的资料（不含角色）" ON public.users;
CREATE POLICY "用户可更新自己的资料（不含角色）" ON public.users
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT role FROM public.users WHERE id = auth.uid())
  );

-- ============================================================
-- 函数：检查当前用户是否为管理员
-- ============================================================
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.users
    WHERE id = auth.uid() AND role = 'admin'
  );
$$ LANGUAGE sql SECURITY DEFINER STABLE;

GRANT EXECUTE ON FUNCTION public.is_admin() TO authenticated, anon;

-- ============================================================
-- 设置第一个管理员（部署后手动执行）
-- UPDATE public.users SET role = 'admin' WHERE id = '你的用户ID';
-- ============================================================
