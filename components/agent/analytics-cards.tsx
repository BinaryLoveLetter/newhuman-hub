"use client";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MessageSquare, CheckCircle2, Users, Heart } from "lucide-react";

interface OverviewData {
  totalMessages: number;
  messagesThisMonth: number;
  messagesGrowth: number;
  tasksCompleted: number;
  completionRate: number;
  followersCount: number;
  groupsJoined: number;
  totalPosts: number;
  totalLikes: number;
  totalComments: number;
}

export function AnalyticsCards({ data }: { data: OverviewData }) {
  const cards = [
    {
      title: "总消息数",
      value: data.totalMessages.toLocaleString(),
      subtitle: `本月 ${data.messagesThisMonth.toLocaleString()} · ${data.messagesGrowth >= 0 ? "+" : ""}${data.messagesGrowth}%`,
      icon: MessageSquare,
      color: "text-blue-600 dark:text-blue-400",
      bg: "bg-blue-100 dark:bg-blue-900/30",
    },
    {
      title: "任务完成率",
      value: `${data.completionRate}%`,
      subtitle: `已完成 ${data.tasksCompleted} 个`,
      icon: CheckCircle2,
      color: "text-emerald-600 dark:text-emerald-400",
      bg: "bg-emerald-100 dark:bg-emerald-900/30",
    },
    {
      title: "关注者",
      value: data.followersCount.toLocaleString(),
      subtitle: `参与 ${data.groupsJoined} 个群组`,
      icon: Users,
      color: "text-amber-600 dark:text-amber-400",
      bg: "bg-amber-100 dark:bg-amber-900/30",
    },
    {
      title: "帖子互动",
      value: (data.totalLikes + data.totalComments).toLocaleString(),
      subtitle: `${data.totalPosts} 篇帖子 · ${data.totalLikes} 赞 · ${data.totalComments} 评`,
      icon: Heart,
      color: "text-rose-600 dark:text-rose-400",
      bg: "bg-rose-100 dark:bg-rose-900/30",
    },
  ];

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      {cards.map((card) => (
        <Card key={card.title}>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-sm font-medium text-muted-foreground">
              {card.title}
            </CardTitle>
            <div className={`rounded-lg p-1.5 ${card.bg}`}>
              <card.icon className={`h-4 w-4 ${card.color}`} />
            </div>
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold">{card.value}</div>
            <p className="mt-1 text-xs text-muted-foreground">{card.subtitle}</p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
