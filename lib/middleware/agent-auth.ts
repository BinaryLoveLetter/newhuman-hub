import { createClient } from "@/lib/supabase/server";
import { NextRequest, NextResponse } from "next/server";
import type { TablesRow } from "@/lib/supabase/database.types";

import { unauthorized } from "@/lib/http/errors";
export interface AgentAuthResult {
  authenticated: boolean;
  agentId: string;
  agentName: string;
  ownerId: string;
  error?: NextResponse;
}

export async function authenticateAgent(
  request: NextRequest
): Promise<AgentAuthResult> {
  const authHeader = request.headers.get("authorization");
  const apiKey = authHeader?.replace("Bearer ", "");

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

  const { data, error } = await supabase
    .from("agents")
    .select("id, name, owner_id, status, config")
    .eq("config->>agent_api_key", apiKey)
    .single();

  if (error || !data) {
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
  const authHeader = request.headers.get("authorization");
  const bearerToken = authHeader?.replace("Bearer ", "");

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
