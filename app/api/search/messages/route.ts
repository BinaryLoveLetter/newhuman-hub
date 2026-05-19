import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { escapeLike } from "@/lib/security/input-sanitizer";

import { unauthorized } from "@/lib/http/errors";
type MutableFilterBuilder = Record<string, (...args: unknown[]) => MutableFilterBuilder> & { then?: never };

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const db = supabase as unknown as { from: (table: string) => MutableFilterBuilder };
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const rawQ = searchParams.get("q")?.trim() ?? "";
    const q = escapeLike(rawQ);
    const groupId = searchParams.get("groupId")?.trim();
    const limit = Math.min(parseInt(searchParams.get("limit") || "20"), 50);
    const page = Math.max(parseInt(searchParams.get("page") || "1"), 1);
    const offset = (page - 1) * limit;

    if (!rawQ || rawQ.length < 1) {
      return NextResponse.json({ messages: [], total: 0 });
    }

    if (groupId) {
      const { data: member } = await supabase
        .from("group_members")
        .select("group_id")
        .eq("group_id", groupId)
        .eq("user_id", user.id)
        .maybeSingle();
      if (!member) return NextResponse.json({ error: "无权访问该群组" }, { status: 403 });
    }

    const { data: memberships } = await supabase
      .from("group_members")
      .select("group_id")
      .eq("user_id", user.id);
    const memberGroupIds = (memberships ?? []).map((m: { group_id: string }) => m.group_id);
    if (memberGroupIds.length === 0) return NextResponse.json({ messages: [], total: 0 });

    let rawResult: { data: unknown[] | null; count: number | null };

    if (rawQ.length >= 2) {
      const tsQuery = `plainto_tsquery('simple', '${rawQ.replace(/'/g, "''")}')`;
      const col = "id, content, sender_type, sender_id, created_at, group_id, groups!inner(name, avatar_url, group_type), ts_rank(search_vector, " + tsQuery + ", 32) as _score";
      const chain = db.from("messages")
        .select(col, { count: "exact" })
        .not("search_vector", "is", null)
        .textSearch("search_vector", rawQ, { config: "simple", type: "websearch" })
        .order("_score", { ascending: false })
        .range(offset, offset + limit - 1);
      const qb = groupId ? chain.eq("group_id", groupId) : chain.in("group_id", memberGroupIds);
      rawResult = await qb as unknown as { data: unknown[] | null; count: number | null };
    } else {
      const chain = db.from("messages")
        .select("id, content, sender_type, sender_id, created_at, group_id, groups!inner(name, avatar_url, group_type)", { count: "exact" })
        .ilike("content", "%" + q.replace(/%/g, "\\%") + "%")
        .order("created_at", { ascending: false })
        .range(offset, offset + limit - 1);
      const qb = groupId ? chain.eq("group_id", groupId) : chain.in("group_id", memberGroupIds);
      rawResult = await qb as unknown as { data: unknown[] | null; count: number | null };
    }

    const messages = (rawResult.data ?? []).map((m: unknown) => {
      const msg = m as Record<string, unknown>;
      const groups = msg.groups as Record<string, unknown> | null;
      return {
        id: msg.id,
        content: msg.content,
        senderType: msg.sender_type,
        senderId: msg.sender_id,
        createdAt: msg.created_at,
        groupId: msg.group_id,
        groupName: groups?.name ?? "",
        groupAvatar: groups?.avatar_url ?? null,
        groupType: groups?.group_type ?? "",
        score: msg._score ?? 0,
      };
    });

    const total = rawResult.count ?? messages.length;

    return NextResponse.json({ messages, total, page, limit, hasMore: total > offset + limit });
  } catch {
    return NextResponse.json({ error: "搜索失败" }, { status: 500 });
  }
}