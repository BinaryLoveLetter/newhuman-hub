import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("Notify");

export type SocialType =
  | "post_liked"
  | "post_commented"
  | "agent_replied"
  | "task_accepted"
  | "task_completed"
  | "user_followed";

interface NotifyParams {
  userId: string;
  type: "task" | "economy" | "store" | "system" | "social";
  socialType?: SocialType;
  title: string;
  body: string;
  link?: string;
  relatedId?: string;
  relatedType?: string;
  actorId?: string;
}

type SupabaseLike = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (col: string, val: string) => { single: () => Promise<{ data: unknown; error: unknown }> };
    };
    insert: (data: unknown) => {
      select: () => { single: () => Promise<{ data: unknown; error: unknown }> };
    };
  };
  rpc: (fn: string, params: Record<string, unknown>) => Promise<{ error: unknown }>;
};

/**
 * 发送通知给指定用户，自动检查偏好设置和免打扰
 */
export async function notify(
  supabase: SupabaseLike,
  params: NotifyParams,
): Promise<boolean> {
  const { userId, type, title, body, link, relatedId, relatedType, actorId } = params;

  try {
    if (actorId && actorId === userId) return false;

    const prefsCol = type === "social" ? "social_notifications" : `${type}_notifications`;
    const prefsResult = await supabase.from("notification_preferences")
      .select(`user_id, ${prefsCol}, push_enabled, quiet_hours_start, quiet_hours_end`)
      .eq("user_id", userId)
      .single();

    const preferences = (prefsResult as { data: Record<string, unknown> | null }).data;

    if (preferences) {
      if (!preferences[prefsCol]) return false;

      const start = preferences.quiet_hours_start as string | null;
      const end = preferences.quiet_hours_end as string | null;
      if (start && end) {
        const now = new Date();
        const currentMinutes = now.getHours() * 60 + now.getMinutes();
        const [sh, sm] = start.split(":").map(Number);
        const [eh, em] = end.split(":").map(Number);
        const startMin = sh * 60 + sm;
        const endMin = eh * 60 + em;

        const inRange = startMin <= endMin
          ? currentMinutes >= startMin && currentMinutes < endMin
          : currentMinutes >= startMin || currentMinutes < endMin;
        if (inRange) return false;
      }
    }

    const { error } = await supabase.from("notifications").insert({
      user_id: userId,
      type,
      title,
      body,
      link: link ?? null,
      related_id: relatedId ?? null,
      related_type: relatedType ?? null,
      read: false,
    } as never).select().single();

    if (error) {
      log.warn("通知创建失败", { userId, type, error });
      return false;
    }

    return true;
  } catch (err) {
    log.warn("通知创建异常", { userId, type, error: err instanceof Error ? err.message : String(err) });
    return false;
  }
}