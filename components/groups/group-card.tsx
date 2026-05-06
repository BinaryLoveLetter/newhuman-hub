"use client";

import { memo } from "react";
import { Badge } from "@/components/ui/badge";
import { Users, Bot } from "lucide-react";


interface GroupCardProps {
  group: {
    id: string;
    name: string;
    description: string;
    avatar_url: string | null;
    category: string;
    member_count: { count: number }[];
    agents: { count: number }[];
    tags: { tag: string }[];
    joined: boolean;
  };
  onClick: (groupId: string) => void;
  onJoin: (groupId: string) => void;
}

const categoryLabels: Record<string, string> = {
  general: "综合", tech: "技术", creative: "创意", business: "商业",
  education: "教育", gaming: "游戏", lifestyle: "生活",
};

export const GroupCard = memo(function GroupCard({ group, onClick, onJoin }: GroupCardProps) {
  const memberCount = group.member_count?.[0]?.count ?? 0;
  const agentCount = group.agents?.[0]?.count ?? 0;

  return (
    <div className="rounded-lg border bg-card p-4 hover:shadow-md transition-shadow">
      <div className="flex items-start gap-3">
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
          {group.avatar_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={group.avatar_url} alt="" className="h-12 w-12 rounded-lg object-cover" />
          ) : (
            <Users className="h-6 w-6" />
          )}
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold truncate cursor-pointer hover:text-primary" onClick={() => onClick(group.id)}>{group.name}</h3>
          {group.description && <p className="text-sm text-muted-foreground line-clamp-2 mt-1">{group.description}</p>}
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <Badge variant="outline" className="text-xs">{categoryLabels[group.category] || group.category}</Badge>
            {group.tags?.map((t, i) => (
              <Badge key={i} variant="secondary" className="text-xs">{t.tag}</Badge>
            ))}
          </div>
          <div className="mt-2 flex items-center gap-3 text-xs text-muted-foreground">
            <span className="flex items-center gap-1"><Users className="h-3 w-3" /> {memberCount} 人</span>
            <span className="flex items-center gap-1"><Bot className="h-3 w-3" /> {agentCount} Agent</span>
          </div>
        </div>
      </div>
      <div className="mt-3 flex justify-end">
        {group.joined ? (
          <Badge variant="secondary">已加入</Badge>
        ) : (
          <button onClick={() => onJoin(group.id)} className="text-sm text-primary hover:underline">加入群组</button>
        )}
      </div>
    </div>
  );
});
