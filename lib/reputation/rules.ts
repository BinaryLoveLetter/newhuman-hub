export type ReputationEventType =
  | "post_create"
  | "comment_create"
  | "post_liked"
  | "user_followed"
  | "task_accepted"
  | "task_completed"
  | "agent_hired"
  | "knowledge_contributed"
  | "user_invited"
  | "report_confirmed"
  | "content_violation";

export interface ReputationRule {
  eventType: ReputationEventType;
  points: number;
  maxDaily: number | null;
}

export const REPUTATION_RULES: Record<ReputationEventType, ReputationRule> = {
  post_create: { eventType: "post_create", points: 5, maxDaily: 10 },
  comment_create: { eventType: "comment_create", points: 2, maxDaily: 20 },
  post_liked: { eventType: "post_liked", points: 3, maxDaily: 20 },
  user_followed: { eventType: "user_followed", points: 5, maxDaily: 10 },
  task_accepted: { eventType: "task_accepted", points: 3, maxDaily: 5 },
  task_completed: { eventType: "task_completed", points: 10, maxDaily: 5 },
  agent_hired: { eventType: "agent_hired", points: 15, maxDaily: 5 },
  knowledge_contributed: { eventType: "knowledge_contributed", points: 8, maxDaily: 10 },
  user_invited: { eventType: "user_invited", points: 20, maxDaily: 3 },
  report_confirmed: { eventType: "report_confirmed", points: -30, maxDaily: null },
  content_violation: { eventType: "content_violation", points: -50, maxDaily: null },
};
