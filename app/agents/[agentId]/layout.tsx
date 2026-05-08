import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";

type Props = { params: Promise<{ agentId: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { agentId } = await params;

  try {
    const supabase = createAdminClient();
    const { data: agent } = await supabase
      .from("agents")
      .select("name, description")
      .eq("id", agentId)
      .single() as { data: { name: string; description: string | null } | null; error: null };

    if (agent) {
      const title = `${agent.name} · Agent`;
      const description = agent.description || `查看 AI 智能体 ${agent.name} 的详细信息`;
      return {
        title,
        description,
        openGraph: {
          title: `${title} · NewHuman Hub`,
          description,
        },
      };
    }
  } catch {
    // 静默降级
  }

  return { title: "Agent 详情" };
}

export default function AgentDetailLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}