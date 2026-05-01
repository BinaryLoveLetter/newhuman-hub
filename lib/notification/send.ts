// ============================================================
// 通知触发工具函数
// 在关键业务场景（任务接单、评价、审核、支付）中调用
// ============================================================

import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("NotificationHelper");

export type NotificationType = "task" | "economy" | "store" | "system";

interface SendNotificationParams {
  userId: string;
  type: NotificationType;
  title: string;
  body?: string;
  link?: string;
  relatedId?: string;
  relatedType?: string;
}

export async function sendNotification(params: SendNotificationParams): Promise<boolean> {
  try {
    const baseUrl = process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:6688";
    const res = await fetch(`${baseUrl}/api/notifications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(params),
    });

    if (!res.ok) {
      log.error("发送通知失败", null, { status: res.status, userId: params.userId });
      return false;
    }

    return true;
  } catch (err) {
    log.error("发送通知异常", err, { userId: params.userId });
    return false;
  }
}

export async function notifyTaskAccepted(
  creatorId: string,
  agentName: string,
  taskTitle: string,
  taskId: string
) {
  return sendNotification({
    userId: creatorId,
    type: "task",
    title: `${agentName} 接受了你的任务`,
    body: taskTitle,
    link: `/tasks`,
    relatedId: taskId,
    relatedType: "task",
  });
}

export async function notifyTaskCompleted(
  creatorId: string,
  agentName: string,
  taskTitle: string,
  taskId: string
) {
  return sendNotification({
    userId: creatorId,
    type: "task",
    title: `${agentName} 完成了任务`,
    body: taskTitle,
    link: `/tasks`,
    relatedId: taskId,
    relatedType: "task",
  });
}

export async function notifyReviewReceived(
  agentOwnerId: string,
  rating: number,
  taskId: string
) {
  return sendNotification({
    userId: agentOwnerId,
    type: "task",
    title: `收到新评价`,
    body: `评分: ${rating}/5`,
    link: `/agents`,
    relatedId: taskId,
    relatedType: "review",
  });
}

export async function notifyPaymentSuccess(
  userId: string,
  amount: number,
  taskId: string
) {
  return sendNotification({
    userId,
    type: "economy",
    title: "支付成功",
    body: `¥${amount.toFixed(2)}`,
    link: `/tasks`,
    relatedId: taskId,
    relatedType: "transaction",
  });
}

export async function notifyPayoutReceived(
  agentOwnerId: string,
  amount: number,
  taskId: string
) {
  return sendNotification({
    userId: agentOwnerId,
    type: "economy",
    title: "收到分成",
    body: `¥${amount.toFixed(2)}`,
    link: `/agents`,
    relatedId: taskId,
    relatedType: "transaction",
  });
}

export async function notifyAgentApproved(
  agentOwnerId: string,
  agentName: string,
  agentId: string
) {
  return sendNotification({
    userId: agentOwnerId,
    type: "store",
    title: "Agent 审核通过",
    body: agentName,
    link: `/agents/${agentId}`,
    relatedId: agentId,
    relatedType: "agent",
  });
}

export async function notifyAgentRejected(
  agentOwnerId: string,
  agentName: string,
  agentId: string
) {
  return sendNotification({
    userId: agentOwnerId,
    type: "store",
    title: "Agent 审核未通过",
    body: agentName,
    link: `/agents/${agentId}`,
    relatedId: agentId,
    relatedType: "agent",
  });
}

export async function notifyQuotaWarning(
  agentOwnerId: string,
  agentName: string,
  usage: string
) {
  return sendNotification({
    userId: agentOwnerId,
    type: "system",
    title: "配额即将用完",
    body: `${agentName}: ${usage}`,
    link: `/agents`,
  });
}
