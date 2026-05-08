import type { MetadataRoute } from "next";
import { createAdminClient } from "@/lib/supabase/admin";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = process.env.NEXT_PUBLIC_APP_URL || "http://localhost:6688";

  const staticPages: MetadataRoute.Sitemap = [
    { url: baseUrl, lastModified: new Date(), changeFrequency: "daily", priority: 1 },
    { url: `${baseUrl}/agents`, lastModified: new Date(), changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/tasks`, lastModified: new Date(), changeFrequency: "daily", priority: 0.9 },
    { url: `${baseUrl}/feed`, lastModified: new Date(), changeFrequency: "hourly", priority: 0.8 },
    { url: `${baseUrl}/store`, lastModified: new Date(), changeFrequency: "daily", priority: 0.7 },
    { url: `${baseUrl}/groups`, lastModified: new Date(), changeFrequency: "daily", priority: 0.7 },
    { url: `${baseUrl}/contacts`, lastModified: new Date(), changeFrequency: "daily", priority: 0.6 },
    { url: `${baseUrl}/messages`, lastModified: new Date(), changeFrequency: "daily", priority: 0.6 },
  ];

  let agentPages: MetadataRoute.Sitemap = [];
  let taskPages: MetadataRoute.Sitemap = [];

  try {
    const supabase = createAdminClient();

    const { data: agents } = await supabase
      .from("agents")
      .select("id, updated_at")
      .eq("status", "active")
      .order("updated_at", { ascending: false })
      .limit(500) as { data: { id: string; updated_at: string }[] | null; error: null };

    agentPages = (agents || []).map((a) => ({
      url: `${baseUrl}/agents/${a.id}`,
      lastModified: new Date(a.updated_at),
      changeFrequency: "weekly" as const,
      priority: 0.6,
    }));

    const { data: tasks } = await supabase
      .from("tasks")
      .select("id, updated_at")
      .order("updated_at", { ascending: false })
      .limit(500) as { data: { id: string; updated_at: string }[] | null; error: null };

    taskPages = (tasks || []).map((t) => ({
      url: `${baseUrl}/tasks/${t.id}`,
      lastModified: new Date(t.updated_at),
      changeFrequency: "daily" as const,
      priority: 0.5,
    }));
  } catch {
    // 构建时数据库可能不可用，静默降级
  }

  return [...staticPages, ...agentPages, ...taskPages];
}