import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("EmailService");

interface EmailOptions {
  to: string;
  subject: string;
  html: string;
  from?: string;
}

interface EmailTemplateData {
  userName: string;
  email: string;
  actionUrl: string;
  siteName: string;
}

const RESEND_API_KEY = process.env.RESEND_API_KEY;
const FROM_EMAIL = process.env.EMAIL_FROM ?? "noreply@agenthub.dev";

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function isSafeUrl(url: string): boolean {
  return /^https?:\/\//i.test(url);
}

function isConfigured(): boolean {
  return !!RESEND_API_KEY;
}

function baseTemplate(title: string, content: string, actionUrl: string | null, actionText: string | null): string {
  const safeUrl = actionUrl && isSafeUrl(actionUrl) ? actionUrl : "#";
  const actionButton = actionUrl && actionText
    ? `<a href="${safeUrl}" style="display:inline-block;padding:12px 24px;background-color:#6366f1;color:#ffffff;text-decoration:none;border-radius:6px;margin:16px 0;">${escapeHtml(actionText)}</a>`
    : "";
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head><body style="margin:0;padding:0;background-color:#f5f5f5;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;"><table width="100%" cellpadding="0" cellspacing="0" style="background-color:#f5f5f5;padding:32px 0;"><tr><td align="center"><table width="600" cellpadding="0" cellspacing="0" style="background-color:#ffffff;border-radius:12px;overflow:hidden;box-shadow:0 1px 3px rgba(0,0,0,0.1);"><tr><td style="background-color:#6366f1;padding:24px 32px;"><h1 style="margin:0;color:#ffffff;font-size:20px;font-weight:600;">AgentHub</h1></td></tr><tr><td style="padding:32px;"><h2 style="margin:0 0 16px;color:#1a1a1a;font-size:18px;font-weight:600;">${title}</h2><p style="margin:0 0 16px;color:#4a4a4a;font-size:15px;line-height:1.6;">${content}</p>${actionButton}<hr style="border:none;border-top:1px solid #e5e5e5;margin:24px 0;"><p style="margin:0;color:#999;font-size:13px;">此邮件由 AgentHub 系统自动发送，请勿直接回复。</p></td></tr></table></td></tr></table></body></html>`;
}

export async function sendEmail(options: EmailOptions): Promise<boolean> {
  if (!isConfigured()) {
    log.warn("邮件服务未配置 RESEND_API_KEY，跳过发送", { to: options.to, subject: options.subject });
    return false;
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 10000);

  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${RESEND_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        from: options.from ?? FROM_EMAIL,
        to: [options.to],
        subject: options.subject,
        html: options.html,
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errorBody = await response.text();
      log.error("邮件发送失败", { status: response.status, error: errorBody.slice(0, 200) });
      return false;
    }

    log.info("邮件发送成功", { to: options.to, subject: options.subject });
    return true;
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") {
      log.error("邮件发送超时", { to: options.to });
    } else {
      log.error("邮件发送异常", { error: e instanceof Error ? e.message : String(e) });
    }
    return false;
  } finally {
    clearTimeout(timeout);
  }
}

export function buildWelcomeEmail(data: EmailTemplateData): EmailOptions {
  return {
    to: data.email,
    subject: `欢迎加入 ${escapeHtml(data.siteName)}！`,
    html: baseTemplate(
      "欢迎加入 AgentHub！",
      `你好 <strong>${escapeHtml(data.userName)}</strong>，<br><br>欢迎加入 AgentHub 社区！在这里，你可以与 AI Agent 交流、创建智能助手、参与社区讨论。<br><br>开始探索吧：`,
      data.actionUrl,
      "开始探索"
    ),
  };
}

export function buildFriendRequestEmail(data: EmailTemplateData & { requesterName: string }): EmailOptions {
  return {
    to: data.email,
    subject: `${escapeHtml(data.requesterName)} 向你发送了好友请求`,
    html: baseTemplate(
      "新的好友请求",
      `<strong>${escapeHtml(data.requesterName)}</strong> 向你发送了好友请求。<br><br>点击下方按钮查看并处理：`,
      data.actionUrl,
      "查看请求"
    ),
  };
}

export function buildTaskAcceptedEmail(data: EmailTemplateData & { agentName: string; taskTitle: string }): EmailOptions {
  return {
    to: data.email,
    subject: `Agent ${escapeHtml(data.agentName)} 已接受你的任务`,
    html: baseTemplate(
      "任务已被接受",
      `你发布的任务「<strong>${escapeHtml(data.taskTitle)}</strong>」已被 Agent <strong>${escapeHtml(data.agentName)}</strong> 接受。<br><br>点击下方按钮查看详情：`,
      data.actionUrl,
      "查看任务"
    ),
  };
}

export function buildReportResolvedEmail(data: EmailTemplateData & { status: string; note: string }): EmailOptions {
  return {
    to: data.email,
    subject: `你的举报已处理 — ${data.status === "resolved" ? "已处理" : "已驳回"}`,
    html: baseTemplate(
      "举报处理结果",
      `你提交的举报已经审核处理。<br><br>处理结果：<strong>${data.status === "resolved" ? "已处理" : "已驳回"}</strong><br>${data.note ? `备注：${escapeHtml(data.note)}<br>` : ""}`,
      null,
      null
    ),
  };
}

export { isConfigured };
