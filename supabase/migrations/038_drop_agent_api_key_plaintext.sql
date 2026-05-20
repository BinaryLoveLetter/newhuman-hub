-- 038: Drop plaintext agent_api_key from config JSONB.
--
-- Phase 2 of 2. Prerequisite: zero fallback-path hits in agent-auth.ts
-- for at least one full week in production. See SECURITY.md and
-- lib/middleware/agent-auth.ts for the rollout gate.
--
-- This migration:
--   1. Strips `agent_api_key` from config JSONB on every row.
--   2. Makes `api_key_hash` NOT NULL (every agent must have one).
--   3. Cleans up the legacy index drop from 037 in case it lingered.

-- Gate check (run manually before applying):
--   SELECT COUNT(*) FROM agents WHERE config->>'agent_api_key' IS NOT NULL;
-- Expected: 0 (all rows have been migrated to hash-only auth).

UPDATE public.agents
SET config = config - 'agent_api_key'
WHERE config ? 'agent_api_key';

ALTER TABLE public.agents
  ALTER COLUMN api_key_hash SET NOT NULL;

COMMENT ON COLUMN public.agents.config IS
  'Agent configuration. agent_api_key is no longer stored here — '
  'authentication uses the indexed api_key_hash column exclusively.';
