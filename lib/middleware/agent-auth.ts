import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import type { TablesRow } from "@/lib/supabase/database.types";
import { hashAgentApiKey } from "@/lib/crypto/agent-key";

import { unauthorized } from "@/lib/http/errors";

// Tolerate "Bearer ", "bearer ", or surrounding whitespace — RFC 6750 says
// the scheme is case-insensitive. The old `.replace("Bearer ", "")` silently
// failed for any other casing, leaking 401s for technically-valid clients.
const BEARER_RE = /^\s*bearer\s+/i;

function extractBearer(authHeader: string | null): string | null {
  if (!authHeader) return null;
  if (!BEARER_RE.test(authHeader)) return null;
  return authHeader.replace(BEARER_RE, "").trim() || null;
}

export interface AgentAuthResult {
  authenticated: boolean;
  agentId: string;
  agentName: string;
  ownerId: string;
  error?: NextResponse;
}

/**
 * Auth flow (phase 1 of hash migration — see supabase/migrations/037):
 *   1. Compute SHA-256(incoming key) → look up via `api_key_hash` column,
 *      which is uniquely indexed. This is the fast path for all rows
 *      backfilled by migration 037.
 *   2. If no row matches (e.g. an agent whose hash hasn't been backfilled
 *      yet because the migration hasn't run, or a stray row inserted
 *      pre-migration after a backup restore), fall back to the legacy
 *      plaintext lookup. The fallback will be removed in a follow-up
 *      migration that drops `config.agent_api_key` entirely.
 */
export async function authenticateAgent(
  request: NextRequest
): Promise<AgentAuthResult> {
  const apiKey = extractBearer(request.headers.get("authorization"));

  if (!apiKey || !apiKey.startsWith("ah_")) {
    return {
      authenticated: false,
      agentId: "",
      agentName: "",
      ownerId: "",
      error: unauthorized("缺少 Agent API Key（Authorization: Bearer ah_...）"),
    };
  }

  const supabase = await createClient();
  const keyHash = hashAgentApiKey(apiKey);

  // Fast path: hash-indexed lookup
  const { data: hashData } = await supabase
    .from("agents")
    .select("id, name, owner_id, status, config")
    .eq("api_key_hash", keyHash)
    .maybeSingle();

  let data = hashData;

  if (!data) {
    // Fallback: legacy plaintext lookup. This path will be removed once
    // migration 038 (drop plaintext column) lands.
    const legacy = await supabase
      .from("agents")
      .select("id, name, owner_id, status, config")
      .eq("config->>agent_api_key", apiKey)
      .maybeSingle();
    data = legacy.data;
  }

  if (!data) {
    return {
      authenticated: false,
      agentId: "",
      agentName: "",
      ownerId: "",
      error: unauthorized("无效的 Agent API Key"),
    };
  }

  const agent = data as TablesRow<"agents">;

  return {
    authenticated: true,
    agentId: agent.id,
    agentName: agent.name,
    ownerId: agent.owner_id,
  };
}

export interface UserOrAgentAuthResult {
  authenticated: boolean;
  mode: "user" | "agent";
  userId: string;
  agentId?: string;
  agentName?: string;
  ownerId?: string;
  error?: NextResponse;
}

export async function authenticateUserOrAgent(
  request: NextRequest
): Promise<UserOrAgentAuthResult> {
  const bearerToken = extractBearer(request.headers.get("authorization"));

  if (bearerToken && bearerToken.startsWith("ah_")) {
    const agentResult = await authenticateAgent(request);
    if (agentResult.authenticated) {
      return {
        authenticated: true,
        mode: "agent",
        userId: agentResult.ownerId,
        agentId: agentResult.agentId,
        agentName: agentResult.agentName,
        ownerId: agentResult.ownerId,
      };
    }
    return {
      authenticated: false,
      mode: "agent",
      userId: "",
      error: agentResult.error,
    };
  }

  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return {
      authenticated: false,
      mode: "user",
      userId: "",
      error: unauthorized(),
    };
  }

  return {
    authenticated: true,
    mode: "user",
    userId: user.id,
  };
}
