import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { escapeLike } from "@/lib/security/input-sanitizer";

import { unauthorized } from "@/lib/http/errors";
export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    const { searchParams } = new URL(request.url);
    const q = escapeLike(searchParams.get("q")?.trim() ?? "");
    if (!q || q.length < 1) return NextResponse.json({ users: [] });

    const { data, error } = await supabase
      .from("users")
      .select("id, username, display_name, avatar_url, bio")
      .or(`username.ilike.%${q}%,display_name.ilike.%${q}%`)
      .neq("id", user.id)
      .limit(20);

    if (error) return NextResponse.json({ error: "搜索失败" }, { status: 500 });

    const { data: friendships } = await supabase
      .from("friendships")
      .select("requester_id, addressee_id, status")
      .or(`requester_id.eq.${user.id},addressee_id.eq.${user.id}`);

    const friendMap = new Map<string, string>();
    for (const f of (friendships ?? []) as { requester_id: string; addressee_id: string; status: string }[]) {
      const otherId = f.requester_id === user.id ? f.addressee_id : f.requester_id;
      friendMap.set(otherId, f.status);
    }

    const users = (data ?? []).map((u: Record<string, unknown>) => ({
      ...u,
      friendshipStatus: friendMap.get(u.id as string) || null,
    }));

    return NextResponse.json({ users });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
