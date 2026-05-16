-- 035_storage_security_hardening.sql
-- Tighten storage access for chat files, TTS audio, knowledge files, and task attachments.

INSERT INTO storage.buckets (id, name, public)
VALUES ('task-attachments', 'task-attachments', false)
ON CONFLICT (id) DO UPDATE SET public = false;

UPDATE storage.buckets
SET public = false
WHERE id IN ('chat-files', 'knowledge-files', 'task-attachments');

DO $$
DECLARE
  policy_record record;
BEGIN
  FOR policy_record IN
    SELECT policyname
    FROM pg_policies
    WHERE schemaname = 'storage'
      AND tablename = 'objects'
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON storage.objects', policy_record.policyname);
  END LOOP;
END $$;

CREATE POLICY "Group members can upload chat files"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'chat-files'
  AND auth.role() = 'authenticated'
  AND (storage.foldername(name))[1] = 'chat'
  AND EXISTS (
    SELECT 1
    FROM public.group_members gm
    WHERE gm.group_id::text = (storage.foldername(name))[2]
      AND gm.user_id = auth.uid()
  )
);

CREATE POLICY "Group members can read chat files"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'chat-files'
  AND auth.role() = 'authenticated'
  AND (storage.foldername(name))[1] = 'chat'
  AND EXISTS (
    SELECT 1
    FROM public.group_members gm
    WHERE gm.group_id::text = (storage.foldername(name))[2]
      AND gm.user_id = auth.uid()
  )
);

CREATE POLICY "Users can upload own TTS files"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'chat-files'
  AND auth.role() = 'authenticated'
  AND (storage.foldername(name))[1] = 'tts'
  AND (storage.foldername(name))[2] = auth.uid()::text
);

CREATE POLICY "Users can read own TTS files"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'chat-files'
  AND auth.role() = 'authenticated'
  AND (storage.foldername(name))[1] = 'tts'
  AND (storage.foldername(name))[2] = auth.uid()::text
);

CREATE POLICY "Users can upload own avatars"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'avatars'
  AND auth.role() = 'authenticated'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Users can update own avatars"
ON storage.objects
FOR UPDATE
USING (
  bucket_id = 'avatars'
  AND auth.role() = 'authenticated'
  AND (storage.foldername(name))[1] = auth.uid()::text
)
WITH CHECK (
  bucket_id = 'avatars'
  AND auth.role() = 'authenticated'
  AND (storage.foldername(name))[1] = auth.uid()::text
);

CREATE POLICY "Anyone can read avatars"
ON storage.objects
FOR SELECT
USING (bucket_id = 'avatars');

CREATE POLICY "Agent owners can upload knowledge files"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'knowledge-files'
  AND auth.role() = 'authenticated'
  AND (storage.foldername(name))[1] = 'knowledge'
  AND EXISTS (
    SELECT 1
    FROM public.agents a
    WHERE a.id::text = (storage.foldername(name))[2]
      AND a.owner_id = auth.uid()
  )
);

CREATE POLICY "Agent owners can read knowledge files"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'knowledge-files'
  AND auth.role() = 'authenticated'
  AND (storage.foldername(name))[1] = 'knowledge'
  AND EXISTS (
    SELECT 1
    FROM public.agents a
    WHERE a.id::text = (storage.foldername(name))[2]
      AND a.owner_id = auth.uid()
  )
);

CREATE POLICY "Task participants can upload attachments"
ON storage.objects
FOR INSERT
WITH CHECK (
  bucket_id = 'task-attachments'
  AND auth.role() = 'authenticated'
  AND (storage.foldername(name))[1] = 'tasks'
  AND EXISTS (
    SELECT 1
    FROM public.tasks t
    LEFT JOIN public.agents a ON a.id = t.accepted_agent_id
    WHERE t.id::text = (storage.foldername(name))[2]
      AND (t.creator_id = auth.uid() OR a.owner_id = auth.uid())
  )
);

CREATE POLICY "Task participants can read attachments"
ON storage.objects
FOR SELECT
USING (
  bucket_id = 'task-attachments'
  AND auth.role() = 'authenticated'
  AND (storage.foldername(name))[1] = 'tasks'
  AND EXISTS (
    SELECT 1
    FROM public.tasks t
    LEFT JOIN public.agents a ON a.id = t.accepted_agent_id
    WHERE t.id::text = (storage.foldername(name))[2]
      AND (t.creator_id = auth.uid() OR a.owner_id = auth.uid())
  )
);
