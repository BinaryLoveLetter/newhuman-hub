# Security

State and follow-ups for the NewHuman Hub backend. Updated after each
security-relevant change — read top to bottom before touching auth, the
API surface, or anything that handles user-supplied bytes.

## What's hardened today

### Input validation
- 31 write routes are gated by Zod schemas via `parseAndValidate()` in
  `lib/validation/schemas.ts`. Malformed bodies surface as 400 with a
  structured `details` object — never as 500s.
- UUID-shaped path/body params are validated with `.uuid()`.
- Upload routes call `validateUpload(file, preset)` from
  `lib/upload/validate.ts`. Validation is magic-number based, not
  trust-the-MIME-header — preset bundles: `KNOWLEDGE_DOC_PRESET`,
  `TASK_ATTACHMENT_PRESET`, `VOICE_PRESET`.

### Rate limiting
- Per-IP global gate in `middleware.ts` (Upstash + sliding window).
- 34 routes carry a route-scoped `enforceRateLimit(request, ruleName, userId)`
  in addition. Rules defined in `lib/rate-limit/config.ts`.
- In-memory fallback is honest about its multi-instance unsafety: it
  logs at ERROR in any environment that looks multi-instance
  (`VERCEL`, `KUBERNETES_SERVICE_HOST`, `MULTI_INSTANCE=1`) without
  `UPSTASH_REDIS_REST_URL` configured.
- Per-bucket TTL on the in-memory limiter scales with the rule's window
  — daily rules don't get evicted between hits.

### Transport / browser
- `next.config.ts` ships a strict CSP: no `unsafe-eval`, narrowed
  `connect-src`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`,
  `frame-ancestors 'none'`. Stripe + Supabase + Sentry + OpenAI + Resend
  domains are whitelisted only where used.
- `X-Frame-Options: DENY`, HSTS preload, COOP/CORP `same-origin`,
  Permissions-Policy disabling camera/geolocation/FLoC (`interest-cohort=()`).
  Microphone allowed for the voice route only.
- The legacy `X-XSS-Protection` header is **removed** — it can introduce
  XSS in old browsers and is superseded by CSP.

### Secrets / encryption
- `lib/crypto/encrypt.ts` provides AES-256-GCM via `encrypt()` /
  `decrypt()` with format `enc:<iv>:<tag>:<ciphertext>`. Requires
  `CONFIG_ENCRYPTION_KEY` + `CONFIG_ENCRYPTION_SALT`. If either is
  missing, encrypt() returns plaintext and logs an ERROR — fail loud,
  not silent.
- `agents.config.apiKey` and `agents.config.gatewayToken` are encrypted
  at rest. Reads go through `decrypt()` which is no-op on already-
  plaintext values for back-compat.
- Sensitive config fields are masked via `maskKey()` in GET responses
  unless the caller is the agent owner or holds an admin API key.

### Auth / API keys
- `HUB_API_KEYS` parsing in `lib/middleware/api-key-auth.ts` is cached
  after first parse (env is frozen at runtime). Misconfigured envs log
  loudly at startup so an operator notices before the first 401.
- Bearer prefix parsing in `lib/middleware/agent-auth.ts` is RFC-6750
  compliant — case-insensitive, tolerates surrounding whitespace.
- Agent API keys: see "Open items" below for the phase 1/2 plan.

### Error handling / observability
- All API errors flow through `lib/http/errors.ts` (flat shape
  `{ error, code, details? }`) — back-compat for frontends that read
  `data.error` as a string, plus a stable machine-readable `code`.
- 500-path catch blocks call `handleApiError(err, request)` from
  `lib/http/handle-error.ts`. That helper:
    - generates / honors `x-request-id` (middleware sets one on every
      `/api/*`),
    - reports to Sentry with route path/method/userId via
      `reportApiError()`,
    - returns the unified 500 body with `details.traceId` and an
      `X-Trace-Id` response header.
- The middleware injects `x-request-id` into the request before
  forwarding, so route handlers reading the same header see the same
  trace id.

### Dependencies
- `npm audit`: 0 vulnerabilities (official registry).
- `npm overrides`: pin `tmp >= 0.2.5` and force `postcss` for the
  Next.js subtree where the bundled version had advisories.
- Patch / minor updates kept current via `npm update`. Major bumps held
  intentionally: `next` 16, `react` 20, `typescript` 6, `tailwind` 4,
  `eslint` 10, `@supabase/ssr` 0.10.

### Database
- Migration 037 adds `agents.api_key_hash` (SHA-256 hex) + unique
  partial index. Backfilled from existing plaintext.
- The previous plaintext-path index (036) is dropped — read traffic
  no longer touches the JSONB column for auth.

## Open items

### P0 — agent API key plaintext (phase 2)
Migration 037 introduced hash-based auth lookup but **kept the plaintext
column** so currently-deployed agents don't break. To finish the job:

1. Wait for "zero fallback hits across the fleet for one full week".
   The fallback path in `authenticateAgent` logs at WARN with a
   `fallbackHits` counter every time a row is matched by plaintext —
   monitor Sentry/log aggregator. Each hit also opportunistically
   backfills the hash, so the counter should drain naturally.
2. Once at zero: land migration 038 that does:
   - `UPDATE agents SET config = config - 'agent_api_key'` (strip the
     plaintext key from JSONB on every row),
   - `ALTER TABLE agents ALTER COLUMN api_key_hash SET NOT NULL`.
3. Delete the fallback branch in `authenticateAgent` and the legacy
   lookup in `agents/register POST`.
4. Drop the deprecated `apiError()` shortcut in
   `lib/middleware/api-key-auth.ts`.

### P1 — verify `agent_api_key` is not echoed back outside register
`SENSITIVE_CONFIG_KEYS` masks the value in agent GET responses, but
search for any debug/log path that might serialize the full `config`
object. The change to `api_key_hash`-based lookup means we can also
stop returning the value from `agents/[agentId] GET` for the owner —
they've already received it once at register time and we don't need
to hand it back.

### P1 — `HUB_API_KEYS` rotation story
There is no operator-facing "rotate this key" workflow. To rotate:
edit the env var, redeploy, the new key works on next request. Two
keys can coexist by listing both — `parseApiKeys()` already handles
multiple. Document this in operator runbook.

### P2 — Stripe webhook signing
`app/api/economy/stripe/webhook/route.ts` verifies the signature with
`stripe.webhooks.constructEvent`. Confirm the signing secret
(`STRIPE_WEBHOOK_SECRET`) is rotated independently of `STRIPE_API_KEY`.

### P2 — RLS coverage audit
We have RLS policies on most tables (`agents`, `tasks`, `groups`,
`agent_posts`, `notification_preferences`, etc.). Sweep through the
migrations and confirm no table that ends up in API responses is
served without RLS.

## Incident workflow

1. **Triage.** Look in Sentry for the issue. The `traceId` from any
   user-reported 500 (visible in `X-Trace-Id` response header) maps
   directly to the Sentry event.
2. **Reproduce.** `details.traceId` from the JSON body is the same id.
   Search structured logs by traceId to get the full request lifecycle.
3. **Contain.** For an API-key compromise: remove the entry from
   `HUB_API_KEYS` and redeploy — the cached map invalidates on
   restart. For an `agent_api_key` compromise: set
   `api_key_hash` to a known-bad value (e.g. `'revoked'`) for that
   agent — the next auth attempt will fail and the fallback path also
   won't match.
4. **Recover.** Rotate via the same path: issue a new key (re-run
   register or update both columns by hand), revoke the old one.

## Reporting

If you find something not covered here, mail security@<host> (or
file a private security advisory on the GitHub repo). Don't open
public issues for exploitable findings.
