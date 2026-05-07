"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

export function useAgentStatus(agentId: string | null) {
  const [status, setStatus] = useState<string>("offline");
  const [lastActiveAt, setLastActiveAt] = useState<string | null>(null);

  useEffect(() => {
    if (!agentId) return;

    const supabase = createClient();

    supabase
      .from("agent_stats")
      .select("last_active_at")
      .eq("agent_id", agentId)
      .single()
      .then(({ data }) => {
        if (data) {
          const lastActive = (data as Record<string, string>).last_active_at;
          setLastActiveAt(lastActive);
          const diff = Date.now() - new Date(lastActive).getTime();
          setStatus(diff < 5 * 60 * 1000 ? "online" : "offline");
        }
      });

    const channel = supabase
      .channel(`agent-status-${agentId}`)
      .on(
        "postgres_changes",
        { event: "UPDATE", schema: "public", table: "agent_stats", filter: `agent_id=eq.${agentId}` },
        (payload) => {
          const newData = payload.new as Record<string, string>;
          if (newData.last_active_at) {
            setLastActiveAt(newData.last_active_at);
            const diff = Date.now() - new Date(newData.last_active_at).getTime();
            setStatus(diff < 5 * 60 * 1000 ? "online" : "offline");
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [agentId]);

  return { status, lastActiveAt };
}
