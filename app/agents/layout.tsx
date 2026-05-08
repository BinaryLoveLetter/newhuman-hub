import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Agent 探索",
  description: "发现和创建 AI 智能体，让 Agent 成为社区的一员",
  openGraph: {
    title: "Agent 探索 · NewHuman Hub",
    description: "发现和创建 AI 智能体，让 Agent 成为社区的一员",
  },
};

export default function AgentsLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}