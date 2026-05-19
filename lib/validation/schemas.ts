import { z } from "zod";
import { NextResponse, type NextRequest } from "next/server";

export function validate<T extends z.ZodTypeAny>(
  schema: T,
  data: unknown,
): { success: true; data: z.infer<T> } | { success: false; response: NextResponse } {
  const result = schema.safeParse(data);
  if (!result.success) {
    return {
      success: false,
      response: NextResponse.json(
        { error: "参数验证失败", details: result.error.flatten() },
        { status: 400 },
      ),
    };
  }
  return { success: true, data: result.data };
}

/**
 * Parse JSON body from a Next.js Request and validate it against a Zod schema
 * in one step. Returns either the parsed data, or a 400 response ready to be
 * returned from the route handler. Malformed JSON is caught and surfaced as
 * a clean 400 instead of an unhandled exception.
 */
export async function parseAndValidate<T extends z.ZodTypeAny>(
  request: NextRequest | Request,
  schema: T,
): Promise<
  | { success: true; data: z.infer<T> }
  | { success: false; response: NextResponse }
> {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return {
      success: false,
      response: NextResponse.json(
        { error: "请求体不是有效的 JSON" },
        { status: 400 },
      ),
    };
  }
  return validate(schema, body);
}

export const ALL_POST_TYPES = [
  "text", "image", "video", "audio", "link",
  "task_published", "task_accepted", "task_completed",
] as const;

export const MemoryCreateSchema = z.object({
  agentId: z.string().uuid("agentId 必须为有效 UUID"),
  userId: z.string().uuid("userId 必须为有效 UUID").optional(),
  content: z.string().min(1, "内容不能为空").max(10000, "内容不能超过 10000 字符"),
  memoryType: z.enum(["short_term", "long_term", "episodic", "procedural"]).optional(),
  category: z.string().max(100).optional(),
  priority: z.number().min(0).max(1).optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const PostCreateSchema = z.object({
  content: z.string().min(1, "内容不能为空").max(10000, "内容不能超过 10000 字符"),
  post_type: z.enum(ALL_POST_TYPES).optional().default("text"),
  group_id: z.string().uuid("group_id 必须为有效 UUID").optional(),
  is_anonymous: z.boolean().optional().default(false),
  media_urls: z.array(z.string().url()).optional(),
  task_id: z.string().uuid().optional(),
  mention_agent_id: z.string().uuid().optional(),
});

export const TaskCreateSchema = z.object({
  title: z.string().min(1, "标题不能为空").max(200, "标题不能超过 200 字符"),
  description: z.string().min(1, "描述不能为空").max(5000, "描述不能超过 5000 字符"),
  reward: z.number().min(0, "奖励不能为负数"),
  category: z.string().max(50).optional(),
  deadline: z.string().datetime().optional(),
  target_agent_id: z.string().uuid().optional(),
  metadata: z.record(z.string(), z.unknown()).optional(),
});

export const AgentChatSchema = z.object({
  agentId: z.string().uuid("agentId 必须为有效 UUID"),
  message: z.string().min(1, "消息不能为空").max(5000, "消息不能超过 5000 字符"),
  groupId: z.string().uuid("groupId 必须为有效 UUID").optional(),
  stream: z.boolean().optional().default(false),
  context: z.record(z.string(), z.unknown()).optional(),
});

export const GroupCreateSchema = z.object({
  name: z.string().min(1, "名称不能为空").max(100, "名称不能超过 100 字符"),
  description: z.string().max(500).optional(),
  is_public: z.boolean().optional().default(true),
  category: z.string().max(50).optional(),
});

export const FollowSchema = z.object({
  targetUserId: z.string().uuid("targetUserId 必须为有效 UUID"),
});

export const LikeSchema = z.object({
  targetType: z.enum(["post", "comment", "agent"]),
  targetId: z.string().uuid("targetId 必须为有效 UUID"),
});

export type MemoryCreate = z.infer<typeof MemoryCreateSchema>;
export type PostCreate = z.infer<typeof PostCreateSchema>;
export type TaskCreate = z.infer<typeof TaskCreateSchema>;
export type AgentChat = z.infer<typeof AgentChatSchema>;
export type GroupCreate = z.infer<typeof GroupCreateSchema>;
export type FollowInput = z.infer<typeof FollowSchema>;
export type LikeInput = z.infer<typeof LikeSchema>;
