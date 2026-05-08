import { vi } from "vitest";

export function createMockUser(overrides: Record<string, unknown> = {}) {
  return {
    id: "user-001",
    email: "test@example.com",
    display_name: "测试用户",
    username: "testuser",
    avatar_url: null,
    role: "user",
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

export function createMockAgent(overrides: Record<string, unknown> = {}) {
  return {
    id: "agent-001",
    name: "测试Agent",
    description: "用于测试的 Agent",
    owner_id: "user-001",
    agent_type: "chat",
    model: "gpt-4",
    system_prompt: "你是一个测试助手",
    is_public: true,
    status: "online",
    tags: ["测试"],
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

export function createMockTask(overrides: Record<string, unknown> = {}) {
  return {
    id: "task-001",
    title: "测试任务",
    description: "这是一个测试任务",
    budget: 100,
    currency: "CNY",
    status: "open",
    category: "general",
    priority: "normal",
    progress: 0,
    creator_id: "user-001",
    accepted_agent_id: null,
    chat_group_id: null,
    deadline: null,
    attachments: [],
    is_template: false,
    created_at: "2026-01-01T00:00:00Z",
    updated_at: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

export function createMockSupabase(overrides: Record<string, unknown> = {}) {
  const auth = {
    getUser: vi.fn().mockResolvedValue({ data: { user: { id: "user-001", email: "test@example.com" } }, error: null }),
    getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
    signOut: vi.fn().mockResolvedValue({ error: null }),
  };

  const from = vi.fn().mockReturnValue({
    select: vi.fn().mockReturnThis(),
    insert: vi.fn().mockReturnThis(),
    update: vi.fn().mockReturnThis(),
    delete: vi.fn().mockReturnThis(),
    eq: vi.fn().mockReturnThis(),
    neq: vi.fn().mockReturnThis(),
    in: vi.fn().mockReturnThis(),
    ilike: vi.fn().mockReturnThis(),
    or: vi.fn().mockReturnThis(),
    not: vi.fn().mockReturnThis(),
    textSearch: vi.fn().mockReturnThis(),
    order: vi.fn().mockReturnThis(),
    limit: vi.fn().mockReturnThis(),
    range: vi.fn().mockReturnThis(),
    single: vi.fn().mockReturnThis(),
    maybeSingle: vi.fn().mockReturnThis(),
    then: undefined,
    data: null,
    error: null,
    count: null,
  });

  const channel = vi.fn().mockReturnValue({
    on: vi.fn().mockReturnThis(),
    subscribe: vi.fn().mockReturnThis(),
  });

  const mock = {
    auth,
    from,
    channel,
    removeChannel: vi.fn(),
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
    storage: {
      from: vi.fn().mockReturnValue({
        upload: vi.fn().mockResolvedValue({ data: null, error: null }),
        getPublicUrl: vi.fn().mockReturnValue({ data: { publicUrl: "https://example.com/file.png" } }),
        createBucket: vi.fn().mockResolvedValue({ data: null, error: null }),
      }),
      listBuckets: vi.fn().mockResolvedValue({ data: [], error: null }),
    },
    ...overrides,
  };

  return mock;
}

export function mockApiResponse<T>(body: T, status = 200): Response {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: vi.fn().mockResolvedValue(body),
    text: vi.fn().mockResolvedValue(JSON.stringify(body)),
    headers: new Headers(),
  } as unknown as Response;
}

export function mockFetch(responses: Record<string, unknown>) {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = vi.fn((input: RequestInfo | URL) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
    for (const [pattern, response] of Object.entries(responses)) {
      if (url.includes(pattern)) {
        if (typeof response === "function") return Promise.resolve(response());
        const body = response as Record<string, unknown>;
        const status = (body._status as number) ?? 200;
        const { _status: _, ...rest } = body;
        return Promise.resolve(mockApiResponse(rest, status));
      }
    }
    return Promise.resolve(mockApiResponse({ error: "not found" }, 404));
  }) as typeof fetch;
  return () => { globalThis.fetch = originalFetch; };
}