import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { sendEmail, isConfigured } from "@/lib/email/service";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

import { badRequest, forbidden, internalError, unauthorized, unavailable, validationError } from "@/lib/http/errors";
const MAX_SUBJECT_LENGTH = 200;
const MAX_HTML_LENGTH = 100000;
const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(request: NextRequest) {
  try {
    const rl = await enforceRateLimit(request, "email_send");
    if (rl) return rl;

    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return unauthorized();

    if (!isConfigured()) {
      return unavailable("邮件服务未配置");
    }

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return validationError("请求体格式错误"); }

    const { to, subject, html } = body as { to?: string; subject?: string; html?: string };
    if (!to || !subject || !html) {
      return validationError("缺少必要参数");
    }
    if (!EMAIL_REGEX.test(to)) {
      return validationError("无效的邮箱地址");
    }
    if (subject.length > MAX_SUBJECT_LENGTH) {
      return badRequest("邮件主题过长");
    }
    if (html.length > MAX_HTML_LENGTH) {
      return badRequest("邮件内容过长");
    }

    const { data: userProfile } = await supabase
      .from("users")
      .select("role")
      .eq("id", user.id)
      .single();

    const role = (userProfile as { role: string } | null)?.role;
    if (role !== "admin") {
      return forbidden("需要管理员权限");
    }

    const success = await sendEmail({ to, subject, html });
    if (!success) {
      return internalError("邮件发送失败");
    }

    return NextResponse.json({ message: "邮件已发送" });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function GET() {
  return NextResponse.json({ configured: isConfigured() });
}
