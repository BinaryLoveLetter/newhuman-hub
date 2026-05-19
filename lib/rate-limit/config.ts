export interface RateLimitRule {
  key: string;
  limit: number;
  window: `${number} ${"s" | "m" | "h" | "d"}`;
  limitAnon?: number;
  windowAnon?: `${number} ${"s" | "m" | "h" | "d"}`;
}

export const RATE_LIMIT_RULES: Record<string, RateLimitRule> = {
  global: {
    key: "global",
    limit: 120,
    window: "1 m",
    limitAnon: 60,
  },
  chat: {
    key: "chat",
    limit: 30,
    window: "1 m",
  },
  feed: {
    key: "feed",
    limit: 10,
    window: "1 h",
  },
  comment: {
    key: "comment",
    limit: 20,
    window: "1 h",
  },
  like: {
    key: "like",
    limit: 60,
    window: "1 h",
  },
  search: {
    key: "search",
    limit: 30,
    window: "1 m",
    limitAnon: 10,
  },
  upload: {
    key: "upload",
    limit: 10,
    window: "1 h",
  },
  register: {
    key: "register",
    limit: 5,
    window: "1 d",
    limitAnon: 5,
  },
  create: {
    key: "create",
    limit: 10,
    window: "1 d",
  },
  workflow: {
    key: "workflow",
    limit: 20,
    window: "1 h",
  },
  sandbox: {
    key: "sandbox",
    limit: 10,
    window: "1 h",
  },
  admin: {
    key: "admin",
    limit: 120,
    window: "1 m",
  },
  friend: {
    key: "friend",
    limit: 20,
    window: "1 h",
  },
  notification: {
    key: "notification",
    limit: 60,
    window: "1 m",
  },
  voice: {
    key: "voice",
    limit: 20,
    window: "1 h",
  },
  knowledge: {
    key: "knowledge",
    limit: 30,
    window: "1 h",
  },
  memory: {
    key: "memory",
    limit: 30,
    window: "1 m",
  },
  store: {
    key: "store",
    limit: 30,
    window: "1 m",
  },
  payment: {
    key: "payment",
    limit: 10,
    window: "1 h",
  },
  conversations: {
    key: "conversations",
    limit: 30,
    window: "1 m",
  },
  data_export: {
    key: "data_export",
    limit: 3,
    window: "1 d",
  },
  account_delete: {
    key: "account_delete",
    limit: 1,
    window: "1 d",
  },
  reports: {
    key: "reports",
    limit: 10,
    window: "1 h",
  },
  moderation: {
    key: "moderation",
    limit: 60,
    window: "1 m",
  },
  email_send: {
    key: "email_send",
    limit: 5,
    window: "1 h",
  },
  dm_create: {
    key: "dm_create",
    limit: 20,
    window: "1 h",
  },
  task: {
    key: "task",
    limit: 30,
    window: "1 h",
  },
  agent_update: {
    key: "agent_update",
    limit: 30,
    window: "1 h",
  },
  group_settings: {
    key: "group_settings",
    limit: 20,
    window: "1 h",
  },
  heartbeat: {
    key: "heartbeat",
    limit: 120,
    window: "1 m",
  },
  profile_update: {
    key: "profile_update",
    limit: 20,
    window: "1 h",
  },
};

export type RateLimitRuleName = keyof typeof RATE_LIMIT_RULES;
