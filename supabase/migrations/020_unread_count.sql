-- 020: 未读消息计数 RPC 函数
-- 修复 conversations API 的未读数计算：从只检查最后一条消息改为聚合所有未读消息

CREATE OR REPLACE FUNCTION public.get_unread_counts(p_user_id UUID)
RETURNS TABLE(group_id UUID, unread_count BIGINT)
LANGUAGE sql
STABLE
SECURITY DEFINER
AS $$
  SELECT
    m.group_id,
    COUNT(*)::BIGINT AS unread_count
  FROM public.messages m
  INNER JOIN public.group_members gm ON m.group_id = gm.group_id
  WHERE gm.user_id = p_user_id
    AND (m.sender_id IS NULL OR m.sender_id != p_user_id)
    AND NOT EXISTS (
      SELECT 1 FROM public.message_reads mr
      WHERE mr.message_id = m.id AND mr.user_id = p_user_id
    )
  GROUP BY m.group_id;
$$;

COMMENT ON FUNCTION public.get_unread_counts(UUID) IS '获取用户在各会话中的未读消息数，聚合查询替代逐条检查';
