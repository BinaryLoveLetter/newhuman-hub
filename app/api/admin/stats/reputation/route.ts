import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { apiError } from "@/lib/middleware/api-key-auth";
import { getSupabaseClient } from "@/lib/supabase/client-helper";

export async function GET(request: NextRequest) {
  const adminCheck = await requireAdmin(request, "readonly");
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  const supabase = await getSupabaseClient(adminCheck);

  try {
    const { data: userReputation } = await supabase
      .from("user_reputation")
      .select("user_id, total_points, trust_level")
      .order("total_points", { ascending: false });

    const { data: agentReputation } = await supabase
      .from("agent_reputation")
      .select("agent_id, reputation_score, total_tasks, avg_rating")
      .order("reputation_score", { ascending: false });

    const trustLevelDistribution: Record<string, number> = {};
    let totalUserPoints = 0;

    for (const ur of (userReputation ?? []) as Record<string, unknown>[]) {
      const level = (ur.trust_level as string) ?? "newcomer";
      trustLevelDistribution[level] = (trustLevelDistribution[level] ?? 0) + 1;
      totalUserPoints += Number(ur.total_points ?? 0);
    }

    const { data: recentEvents } = await supabase
      .from("reputation_events")
      .select("id, user_id, event_type, points, reference_id, created_at")
      .order("created_at", { ascending: false })
      .limit(50);

    const { data: agents } = await supabase
      .from("agents")
      .select("id, name");

    const agentMap = new Map(
      (agents ?? []).map((a: Record<string, unknown>) => [a.id as string, a.name as string])
    );

    const { data: users } = await supabase
      .from("users")
      .select("id, username, display_name");

    const userMap = new Map(
      (users ?? []).map((u: Record<string, unknown>) => [u.id as string, {
        name: (u.display_name as string) || (u.username as string) || "Unknown",
      }])
    );

    const topUsers = (userReputation ?? [])
      .slice(0, 20)
      .map((ur: Record<string, unknown>) => {
        const uid = ur.user_id as string;
        const u = userMap.get(uid);
        return {
          id: uid,
          name: u?.name ?? "Unknown",
          points: Number(ur.total_points ?? 0),
          level: (ur.trust_level as string) ?? "newcomer",
        };
      });

    const agentRanking = (agentReputation ?? [])
      .slice(0, 20)
      .map((ar: Record<string, unknown>) => ({
        agentId: ar.agent_id as string,
        agentName: agentMap.get(ar.agent_id as string) ?? "Unknown",
        reputationScore: Number(ar.reputation_score ?? 0),
        totalTasks: Number(ar.total_tasks ?? 0),
        avgRating: Number(ar.avg_rating ?? 0),
      }));

    return NextResponse.json({
      summary: {
        totalUsers: (userReputation ?? []).length,
        totalUserPoints,
        totalAgents: (agentReputation ?? []).length,
      },
      trustLevelDistribution,
      topUsers,
      agentRanking,
      recentEvents: (recentEvents ?? []).map((e: Record<string, unknown>) => ({
        id: e.id,
        userId: e.user_id,
        eventType: e.event_type,
        points: Number(e.points ?? 0),
        referenceId: e.reference_id,
        createdAt: e.created_at,
      })),
    });
  } catch {
    return apiError("VALIDATION_ERROR", "获取声誉统计失败", 500);
  }
}
