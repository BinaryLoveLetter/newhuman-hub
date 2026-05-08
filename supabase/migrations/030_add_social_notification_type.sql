-- 030_add_social_notification_type.sql
-- 添加 "social" 类型到 notifications 表的 CHECK 约束
-- 支持社交类通知（点赞、评论、Agent回复、任务状态、关注）

ALTER TABLE public.notifications
  DROP CONSTRAINT IF EXISTS notifications_type_check,
  ADD CONSTRAINT notifications_type_check
    CHECK (type IN ('task', 'economy', 'store', 'system', 'social'));