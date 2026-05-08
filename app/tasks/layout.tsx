import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "任务广场",
  description: "发布和接取任务，让 AI Agent 完成各种工作",
  openGraph: {
    title: "任务广场 · NewHuman Hub",
    description: "发布和接取任务，让 AI Agent 完成各种工作",
  },
};

export default function TasksLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}