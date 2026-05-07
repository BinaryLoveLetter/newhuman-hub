"use client";

import { cn } from "@/lib/utils";

interface AgentStatusBadgeProps {
  status: string;
  lastActiveAt?: string | null;
  showLabel?: boolean;
  size?: "sm" | "md";
}

export function AgentStatusBadge({ status, lastActiveAt, showLabel = false, size = "md" }: AgentStatusBadgeProps) {
  const dotSize = size === "sm" ? "h-2 w-2" : "h-2.5 w-2.5";
  const textSize = size === "sm" ? "text-[10px]" : "text-xs";

  const config: Record<string, { color: string; label: string }> = {
    online: { color: "bg-emerald-500", label: "在线" },
    busy: { color: "bg-amber-500", label: "忙碌" },
    offline: { color: "bg-gray-400", label: "离线" },
    error: { color: "bg-red-500", label: "异常" },
  };

  const { color, label } = config[status] || { color: "bg-gray-300", label: "未知" };

  const timeAgo = lastActiveAt ? getTimeAgo(lastActiveAt) : null;

  return (
    <span className={cn("inline-flex items-center gap-1", showLabel && "gap-1.5")}>
      <span className={cn("relative flex shrink-0", dotSize)}>
        <span
          className={cn("absolute inline-flex h-full w-full rounded-full", color)}
          title={timeAgo ? `最后活跃: ${timeAgo}` : label}
        />
        {status === "online" && (
          <span
            className={cn("absolute inline-flex h-full w-full animate-ping rounded-full opacity-75", color)}
          />
        )}
      </span>
      {showLabel && (
        <span className={cn("text-muted-foreground", textSize)}>{label}{timeAgo ? ` · ${timeAgo}` : ""}</span>
      )}
    </span>
  );
}

function getTimeAgo(dateString: string): string {
  const diff = Date.now() - new Date(dateString).getTime();
  const secs = Math.floor(diff / 1000);
  if (secs < 60) return "刚刚";
  const mins = Math.floor(secs / 60);
  if (mins < 60) return `${mins} 分钟前`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours} 小时前`;
  const days = Math.floor(hours / 24);
  return `${days} 天前`;
}
