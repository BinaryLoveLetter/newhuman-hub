import type { Metadata } from "next";
import { createAdminClient } from "@/lib/supabase/admin";

type Props = { params: Promise<{ id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { id } = await params;

  try {
    const supabase = createAdminClient();
    const { data: task } = await supabase
      .from("tasks")
      .select("title, description")
      .eq("id", id)
      .single() as { data: { title: string; description: string | null } | null; error: null };

    if (task) {
      const title = task.title;
      const description = task.description || `任务：${task.title}`;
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

  return { title: "任务详情" };
}

export default function TaskDetailLayout({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}