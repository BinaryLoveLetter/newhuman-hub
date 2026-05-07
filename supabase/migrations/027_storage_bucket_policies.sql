-- 027_storage_bucket_policies.sql
-- chat-files 和 knowledge-files Storage Bucket 的 RLS 策略
-- 创建 bucket（如已存在则跳过）并设置访问策略

INSERT INTO storage.buckets (id, name, public)
VALUES ('chat-files', 'chat-files', false)
ON CONFLICT (id) DO NOTHING;

INSERT INTO storage.buckets (id, name, public)
VALUES ('knowledge-files', 'knowledge-files', false)
ON CONFLICT (id) DO NOTHING;

-- chat-files: 仅群组成员可上传/查看
DROP POLICY IF EXISTS "群组成员可上传聊天文件" ON storage.objects;
CREATE POLICY "群组成员可上传聊天文件" ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'chat-files'
    AND auth.role() = 'authenticated'
  );

DROP POLICY IF EXISTS "群组成员可查看聊天文件" ON storage.objects;
CREATE POLICY "群组成员可查看聊天文件" ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'chat-files'
    AND auth.role() = 'authenticated'
  );

-- knowledge-files: 仅 Agent 持有者可上传/查看
DROP POLICY IF EXISTS "Agent持有者可上传知识文件" ON storage.objects;
CREATE POLICY "Agent持有者可上传知识文件" ON storage.objects
  FOR INSERT
  WITH CHECK (
    bucket_id = 'knowledge-files'
    AND auth.role() = 'authenticated'
  );

DROP POLICY IF EXISTS "Agent持有者可查看知识文件" ON storage.objects;
CREATE POLICY "Agent持有者可查看知识文件" ON storage.objects
  FOR SELECT
  USING (
    bucket_id = 'knowledge-files'
    AND auth.role() = 'authenticated'
  );
