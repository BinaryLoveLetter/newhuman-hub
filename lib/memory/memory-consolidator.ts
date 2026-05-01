import { createClient } from "@/lib/supabase/server";

export interface ConsolidationResult {
  action: "create" | "update" | "skip";
  targetId?: string;
  mergedContent?: string;
}

interface ExistingMemory {
  id: string;
  content: string;
  importance: number;
}

export async function consolidateBeforeStore(params: {
  agentId: string;
  groupId?: string;
  userId?: string;
  memoryType: "short_term" | "long_term";
  newContent: string;
}): Promise<ConsolidationResult> {
  const supabase = await createClient();

  let query = supabase
    .from("agent_memories")
    .select("id, content, importance")
    .eq("agent_id", params.agentId)
    .eq("memory_type", params.memoryType)
    .order("created_at", { ascending: false })
    .limit(5);

  if (params.groupId) query = query.eq("group_id", params.groupId);
  else query = query.is("group_id", null);
  if (params.userId) query = query.eq("user_id", params.userId);
  else query = query.is("user_id", null);

  const { data: existing } = await query;
  if (!existing?.length) return { action: "create" };

  const typedExisting = existing as unknown as ExistingMemory[];

  for (const mem of typedExisting) {
    const overlap = textOverlap(mem.content, params.newContent);
    if (overlap > 0.6) {
      if (params.newContent.length > mem.content.length * 1.3) {
        return { action: "update", targetId: mem.id, mergedContent: params.newContent };
      }
      return { action: "skip" };
    }
  }

  return { action: "create" };
}

function textOverlap(a: string, b: string): number {
  const wordsA = new Set(a.toLowerCase().split(/\s+/));
  const wordsB = new Set(b.toLowerCase().split(/\s+/));
  if (wordsA.size === 0 && wordsB.size === 0) return 1;
  let common = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) common++;
  }
  return common / Math.max(wordsA.size, wordsB.size);
}
