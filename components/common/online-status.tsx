"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";

type PresenceStatus = "online" | "away" | "offline" | "busy";

interface OnlineStatusProps {
  userId: string;
  size?: "sm" | "md";
}

export function OnlineStatus({ userId, size = "sm" }: OnlineStatusProps) {
  const [status, setStatus] = useState<PresenceStatus>("offline");

  useEffect(() => {
    async function load() {
      const supabase = createClient();
      const { data } = await supabase.from("user_presence").select("status").eq("user_id", userId).single();
      if (data) setStatus((data as { status: PresenceStatus }).status);
    }
    load();

    const supabase = createClient();
    const channel = supabase
      .channel(`presence-${userId}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "user_presence",
        filter: `user_id=eq.${userId}`,
      }, (payload) => {
        const newStatus = (payload.new as { status: PresenceStatus })?.status;
        if (newStatus) setStatus(newStatus);
      })
      .subscribe();

    return () => { supabase.removeChannel(channel); };
  }, [userId]);

  const dotSize = size === "sm" ? "h-2.5 w-2.5" : "h-3 w-3";
  const colors: Record<PresenceStatus, string> = {
    online: "bg-green-500",
    away: "bg-yellow-500",
    busy: "bg-red-500",
    offline: "bg-gray-400",
  };

  const labels: Record<PresenceStatus, string> = {
    online: "在线",
    away: "离开",
    busy: "忙碌",
    offline: "离线",
  };

  return (
    <span className="relative inline-flex items-center" title={labels[status]}>
      <span className={`${dotSize} rounded-full ${colors[status]} ring-2 ring-background`} />
    </span>
  );
}
