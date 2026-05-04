import { createClient } from "@/lib/supabase/server";
import type { ReputationEventType } from "./rules";
import { REPUTATION_RULES } from "./rules";
import { getTrustLevel, type TrustLevelName } from "./trust-levels";

export interface ReputationResult {
  success: boolean;
  points: number;
  totalPoints: number;
  trustLevel: TrustLevelName;
}

export async function addReputationPoints(
  userId: string,
  eventType: ReputationEventType,
  referenceId?: string,
  referenceType?: string
): Promise<ReputationResult | null> {
  const rule = REPUTATION_RULES[eventType];
  if (!rule) return null;

  const supabase = await createClient();

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const { error } = await (supabase.rpc as any)("add_reputation_points", {
    p_user_id: userId,
    p_event_type: eventType,
    p_points: rule.points,
    p_reference_id: referenceId ?? null,
    p_reference_type: referenceType ?? null,
  });

  if (error) return null;

  const { data: rep } = await supabase
    .from("user_reputation")
    .select("total_points, trust_level")
    .eq("user_id", userId)
    .single();

  const repData = rep as unknown as Record<string, unknown> | null;
  const totalPoints = (repData?.total_points as number) ?? 0;
  const trustLevel = (repData?.trust_level as TrustLevelName) ?? "newcomer";

  return {
    success: true,
    points: rule.points,
    totalPoints,
    trustLevel,
  };
}

export async function getUserReputation(userId: string): Promise<{
  totalPoints: number;
  trustLevel: TrustLevelName;
  levelInfo: ReturnType<typeof getTrustLevel>;
} | null> {
  const supabase = await createClient();

  const { data } = await supabase
    .from("user_reputation")
    .select("total_points, trust_level")
    .eq("user_id", userId)
    .single();

  if (!data) return null;

  const rep = data as unknown as Record<string, unknown>;
  const totalPoints = rep.total_points as number;
  const trustLevel = rep.trust_level as TrustLevelName;

  return {
    totalPoints,
    trustLevel,
    levelInfo: getTrustLevel(totalPoints),
  };
}
