"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Users, ArrowRight, Flame } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

interface HotGroup {
  id: string;
  name: string;
  description: string;
  member_count: number;
}

export function HotGroups() {
  const [groups, setGroups] = useState<HotGroup[]>([]);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const sevenDaysAgo = new Date(Date.now() - 7 * 86400000).toISOString();

      const { data: activeGroups } = await supabase
        .from("messages")
        .select("group_id")
        .gte("created_at", sevenDaysAgo);

      if (!activeGroups || activeGroups.length === 0) return;

      const groupCounts = new Map<string, number>();
      for (const msg of activeGroups as { group_id: string }[]) {
        groupCounts.set(msg.group_id, (groupCounts.get(msg.group_id) ?? 0) + 1);
      }

      const topGroupIds = [...groupCounts.entries()]
        .sort(([, a], [, b]) => b - a)
        .slice(0, 4)
        .map(([id]) => id);

      const { data: groupsData } = await supabase
        .from("groups")
        .select("id, name, description")
        .in("id", topGroupIds);

      if (!groupsData || groupsData.length === 0) return;

      const typedGroups = groupsData as { id: string; name: string; description: string }[];
      const results: HotGroup[] = typedGroups.map(g => ({
        ...g,
        member_count: groupCounts.get(g.id) ?? 0,
      }));

      setGroups(results);
    })();
  }, []);

  if (groups.length === 0) return null;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="flex items-center gap-2 text-sm font-semibold">
          <Flame className="h-4 w-4 text-orange-500" />
          热门群组
        </h3>
        <Link href="/groups" className="flex items-center gap-1 text-xs text-muted-foreground hover:text-primary">
          全部群组 <ArrowRight className="h-3 w-3" />
        </Link>
      </div>
      <div className="grid gap-2 sm:grid-cols-2">
        {groups.map((group) => (
          <Link
            key={group.id}
            href={`/groups/${group.id}`}
            className="flex items-center gap-3 rounded-lg border border-border bg-card p-3 shadow-sm transition-all hover:border-primary/30"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400">
              <Users className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-medium truncate">{group.name}</p>
              <p className="text-[11px] text-muted-foreground truncate">
                {group.description || "群组讨论"}
              </p>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}
