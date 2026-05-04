import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sendEmail, isConfigured } from "@/lib/email/service";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    if (!isConfigured()) {
      return NextResponse.json({ error: "邮件服务未配置" }, { status: 503 });
    }

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { to, subject, html } = body as { to?: string; subject?: string; html?: string };
    if (!to || !subject || !html) {
      return NextResponse.json({ error: "缺少必要参数" }, { status: 400 });
    }

    const { data: userProfile } = await supabase
      .from("users")
      .select("role")
      .eq("id", user.id)
      .single();

    const role = (userProfile as { role: string } | null)?.role;
    if (role !== "admin") {
      return NextResponse.json({ error: "需要管理员权限" }, { status: 403 });
    }

    const success = await sendEmail({ to, subject, html });
    if (!success) {
      return NextResponse.json({ error: "邮件发送失败" }, { status: 500 });
    }

    return NextResponse.json({ message: "邮件已发送" });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ configured: isConfigured() });
}
