import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { buildUserProfile } from "@/lib/personalization/profile-builder";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("UserProfileAPI");

export async function GET(_request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("user_id, interests, interest_score, active_hours, updated_at")
      .eq("user_id", user.id)
      .single();

    if (!profile) {
      const typedProfile = {
        user_id: user.id,
        interests: [] as string[],
        interest_score: {} as Record<string, number>,
        active_hours: [0] as number[],
        updated_at: new Date().toISOString(),
      };
      return NextResponse.json({ profile: typedProfile });
    }

    const typedProfile = profile as {
      user_id: string;
      interests: string[];
      interest_score: Record<string, number>;
      active_hours: number[];
      updated_at: string;
    };

    return NextResponse.json({ profile: typedProfile });
  } catch (e) {
    log.error("获取用户画像失败", { error: e instanceof Error ? e.message : String(e) });
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function POST(_request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    const success = await buildUserProfile(user.id);

    if (!success) {
      return NextResponse.json({ error: "画像构建失败" }, { status: 500 });
    }

    const { data: profile } = await supabase
      .from("user_profiles")
      .select("user_id, interests, interest_score, active_hours, updated_at")
      .eq("user_id", user.id)
      .single();

    return NextResponse.json({
      profile,
      message: "画像已更新",
    });
  } catch (e) {
    log.error("刷新用户画像失败", { error: e instanceof Error ? e.message : String(e) });
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
