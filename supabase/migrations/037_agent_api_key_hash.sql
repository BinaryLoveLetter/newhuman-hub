-- 037: Store agent API keys as SHA-256 hashes instead of plaintext.
--
-- Phase 1 of 2 (this migration). See SECURITY.md (or the auth follow-up
-- note in `lib/middleware/agent-auth.ts`) for the multi-step plan.
--
-- Today: `agents.config->>'agent_api_key'` holds the **plaintext** key.
-- Anyone with read access to that JSONB column — admin tooling, leaked
-- backup, SQL injection on an unrelated table that joins agents — can
-- impersonate every registered agent. This is the worst remaining auth
-- vulnerability in the codebase.
--
-- This migration:
--   1. Adds an indexed `api_key_hash` column (SHA-256 hex).
--   2. Backfills it from existing plaintext rows so authentication can
--      switch to hash lookup without breaking already-issued keys.
--   3. Drops the old plaintext-based index (036) because the application
--      code is being switched to look up by hash, not by plaintext.
--
-- The plaintext column is intentionally **kept** in this migration to
-- preserve back-compat for the rollout window. A follow-up migration
-- will drop it once we've verified production traffic is hash-based.

CREATE EXTENSION IF NOT EXISTS pgcrypto;

ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS api_key_hash text;

UPDATE public.agents
SET api_key_hash = encode(digest(config->>'agent_api_key', 'sha256'), 'hex')
WHERE config->>'agent_api_key' IS NOT NULL
  AND api_key_hash IS NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_agents_api_key_hash
  ON public.agents (api_key_hash)
  WHERE api_key_hash IS NOT NULL;

-- The plaintext-path index from migration 036 is now redundant:
-- authentication queries land on `api_key_hash`, not on the JSONB path.
-- Keeping it would waste write amplification on every agent insert/update
-- without any read benefit. The unique constraint hedge from 036 carries
-- over to the new index (also UNIQUE).
DROP INDEX IF EXISTS public.idx_agents_config_agent_api_key;

COMMENT ON COLUMN public.agents.api_key_hash IS
  'SHA-256 hex digest of the agent API key. Used for O(1) authentication '
  'lookup. The plaintext key is shown to the user exactly once at register '
  'time and never persisted in cleartext after the follow-up migration.';
