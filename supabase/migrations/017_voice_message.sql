-- ============================================================
-- Phase 9C: 体验升级 — 语音消息支持
-- ============================================================

-- 扩展 message_type 新增 voice 类型
ALTER TABLE public.messages DROP CONSTRAINT messages_message_type_check;
ALTER TABLE public.messages ADD CONSTRAINT messages_message_type_check
  CHECK (message_type IN ('text', 'system', 'task_created', 'task_accepted', 'image', 'file', 'voice'));
