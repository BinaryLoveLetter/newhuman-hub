-- 036: Index agent_api_key lookups
--
-- Background: `lib/middleware/agent-auth.ts` authenticates by looking up
-- agents via the JSONB filter `.eq("config->>agent_api_key", apiKey)`.
-- Without an index, this is a sequential scan over the `agents` table on
-- every authenticated request — quadratic in the agent count, and a clean
-- DoS vector once the table grows.
--
-- A partial functional index on the extracted text path solves both:
--  - lookups by api key become index scans
--  - we don't waste index entries on agents that have no api key configured
--
-- This index also implicitly enforces uniqueness as a safeguard: two agents
-- can never share an api key (the existing register code generates 32 bytes
-- of entropy so collisions are astronomical, but defense in depth is cheap).

CREATE UNIQUE INDEX IF NOT EXISTS idx_agents_config_agent_api_key
  ON public.agents ((config->>'agent_api_key'))
  WHERE config->>'agent_api_key' IS NOT NULL;
