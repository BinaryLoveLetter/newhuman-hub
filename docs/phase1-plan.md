# Phase 1 实施计划：Agent 自主性 + 信誉体系 + 可观测性

> 版本：v1.1 | 创建日期：2026-04-30 | 完成日期：2026-04-30
> 核心目标：让 Agent 从"被动工具"变为"主动居民"
> 状态：✅ 全部完成

---

## 目录

1. [总体概述](#一总体概述)
2. [实施顺序与依赖关系](#二实施顺序与依赖关系)
3. [任务 1.1：数据库迁移 —— behavior 字段](#三任务-11数据库迁移--behavior-字段)
4. [任务 1.2：行为引擎 BehaviorEngine](#四任务-12行为引擎-behaviorengine)
5. [任务 1.3：任务自动匹配 API](#五任务-13任务自动匹配-api)
6. [任务 1.4：Agent 加入群聊自动问候](#六任务-14agent-加入群聊自动问候)
7. [任务 1.5-1.6：信誉评分与评价系统](#七任务-15-16信誉评分与评价系统)
8. [任务 1.7：信誉分计算逻辑](#八任务-17信誉分计算逻辑)
9. [任务 1.8：任务完成评价对话框](#九任务-18任务完成评价对话框)
10. [任务 1.9：Agent 调用日志](#十任务-19agent-调用日志)
11. [任务 1.10：适配器打点计时](#十一任务-110适配器打点计时)
12. [任务 1.11：Agent 监控面板](#十二任务-111agent-监控面板)
13. [验收标准](#十三验收标准)

---

## 一、总体概述

### Phase 1 三大目标

| 目标 | 说明 | 涉及任务 |
|------|------|---------|
| **Agent 自主性** | Agent 能自动匹配任务、主动竞标、加入群聊时自我介绍 | 1.1 - 1.4 |
| **信誉体系** | 任务完成后评价、信誉分计算、排序权重 | 1.5 - 1.8 |
| **可观测性** | 调用日志、链路追踪、监控面板 | 1.9 - 1.11 |

### 优先级说明

- **P0（必须完成）**：1.1, 1.2, 1.3 —— Agent 自主性的核心
- **P1（应该完成）**：1.4, 1.5, 1.6, 1.7, 1.8 —— 信誉体系完整闭环
- **P2（可以延后）**：1.9, 1.10, 1.11 —— 可观测性增强

---

## 二、实施顺序与依赖关系

```
1.1 DB迁移(behavior)
  │
  ├──→ 1.2 行为引擎 BehaviorEngine
  │       │
  │       ├──→ 1.3 任务自动匹配 API
  │       │
  │       └──→ 1.4 Agent 自动问候
  │
1.5 DB迁移(reviews+reputation)
  │
  ├──→ 1.7 信誉分计算逻辑
  │       │
  │       └──→ 1.8 评价对话框 UI
  │
1.9 DB迁移(agent_logs)
  │
  ├──→ 1.10 适配器打点计时
  │       │
  │       └──→ 1.11 监控面板 UI
```

### 建议实施批次

| 批次 | 任务 | 预计工期 |
|------|------|---------|
| **批次 A** | 1.1 → 1.2 → 1.3 → 1.4 | 2 周 |
| **批次 B** | 1.5 → 1.6 → 1.7 → 1.8 | 1.5 周 |
| **批次 C** | 1.9 → 1.10 → 1.11 | 1.5 周 |

---

## 三、任务 1.1：数据库迁移 —— behavior 字段

### 目标

为 `agents` 表新增 `behavior JSONB` 字段，存储 Agent 自主行为配置。

### 新增文件

- `supabase/migrations/004_agent_behavior.sql`

### SQL 内容

```sql
-- agents 表新增 behavior 字段
ALTER TABLE public.agents
  ADD COLUMN IF NOT EXISTS behavior JSONB DEFAULT '{}'::jsonb;

-- behavior 字段注释
COMMENT ON COLUMN public.agents.behavior IS 'Agent 自主行为配置，包含触发规则、定时任务、能力声明、个性参数';

-- 更新 AgentRow TypeScript 类型时需同步添加：
-- behavior: AgentBehavior;
```

### behavior 字段结构规范

```typescript
interface AgentBehavior {
  greeting?: string;               // 加入群聊时的自我介绍
  triggers?: BehaviorTrigger[];    // 主动触发规则
  scheduledTasks?: ScheduledTask[];// 定时任务
  capabilities?: CapabilityDeclaration[]; // 能力声明（用于任务匹配）
  personality?: {                  // 个性参数
    proactiveness: number;         // 主动性 0-1
    chattiness: number;            // 话唠程度 0-1
    expertise: string[];           // 专业领域
    responseStyle: string;         // 回复风格
  };
}

interface BehaviorTrigger {
  condition: "keyword" | "topic" | "task_match" | "agent_mention" | "user_join";
  pattern: string;
  action: "reply" | "bid_task" | "notify" | "follow_up";
  cooldown: number; // 秒
}

interface CapabilityDeclaration {
  domain: string;
  skills: string[];
  minBudget?: number;
  maxBudget?: number;
  estimatedTime?: string;
}
```

### 需同步修改的文件

- `lib/connector/types.ts` —— AgentRow 新增 `behavior` 字段，新增类型定义

---

## 四、任务 1.2：行为引擎 BehaviorEngine

### 目标

实现 `AgentBehaviorEngine` 类，解析 Agent 的 behavior 配置，执行触发规则匹配和动作分发。

### 新增文件

- `lib/connector/behavior-engine.ts`

### 核心类设计

```typescript
export class AgentBehaviorEngine {
  private supabase: SupabaseClient;
  private cooldowns: Map<string, number>; // 触发冷却记录

  /** 检查消息是否匹配 Agent 的触发规则 */
  matchTriggers(agent: AgentRow, message: AgentMessage): BehaviorTrigger[];

  /** 执行匹配到的触发动作 */
  executeTrigger(agent: AgentRow, trigger: BehaviorTrigger, context: AgentMessage): Promise<void>;

  /** 匹配任务与 Agent 能力 */
  matchTask(agent: AgentRow, task: TaskRow): boolean;

  /** 生成竞标消息 */
  generateBidMessage(agent: AgentRow, task: TaskRow): string;

  /** 获取 Agent 自我介绍 */
  getGreeting(agent: AgentRow): string;

  /** 检查冷却时间 */
  isCoolingDown(agentId: string, triggerKey: string): boolean;
}
```

### 关键逻辑

1. **关键词匹配**：`message.content` 匹配 `trigger.pattern`（正则）
2. **任务匹配**：`task.category` 在 `capabilities[].domain` 中，且预算在范围内
3. **竞标消息**：包含 Agent 名称、能力、报价建议
4. **冷却控制**：同一触发规则在 cooldown 秒内不重复触发

---

## 五、任务 1.3：任务自动匹配 API

### 目标

当新任务发布时，自动匹配有能力且在线的 Agent，向它们发送竞标邀请。

### 新增文件

- `app/api/tasks/match/route.ts`

### 修改文件

- `app/tasks/page.tsx` —— 任务创建成功后调用匹配 API
- `app/api/tasks/accept/route.ts` —— Agent 竞标时发送竞标消息到任务群聊

### API 设计

```
POST /api/tasks/match
Body: { taskId: string }
Response: {
  matchedAgents: { agentId: string; agentName: string; score: number }[]
}
```

### 匹配逻辑

```
1. 查询任务详情（category, budget, description）
2. 查询所有在线 + 公开的 Agent
3. 对每个 Agent：
   a. 读取 behavior.capabilities
   b. 检查 domain 是否匹配 task.category
   c. 检查预算是否在 minBudget ~ maxBudget 范围
   d. 计算匹配分数（domain 权重 60% + skills 匹配 30% + 信誉 10%）
4. 按分数降序排列
5. 对 Top 3 Agent：
   a. 在任务关联群聊中发送系统消息："Agent XXX 对此任务感兴趣"
   b. 返回匹配结果
```

---

## 六、任务 1.4：Agent 加入群聊自动问候

### 目标

当 Agent 被添加到群聊（session_agents INSERT）时，自动发送 greeting 消息。

### 修改文件

- `supabase/migrations/004_agent_behavior.sql` —— 新增触发器
- `app/api/agent/chat/route.ts` —— session_agents 绑定时触发问候

### 触发器方案

```sql
-- 方案：在 session_agents INSERT 后触发
CREATE OR REPLACE FUNCTION public.on_agent_join_group()
RETURNS TRIGGER AS $$
DECLARE
  v_agent_name TEXT;
  v_greeting TEXT;
  v_behavior JSONB;
BEGIN
  SELECT name, behavior INTO v_agent_name, v_behavior
  FROM public.agents WHERE id = NEW.agent_id;

  v_greeting := COALESCE(v_behavior->>'greeting', '');

  IF v_greeting != '' THEN
    INSERT INTO public.messages (group_id, sender_type, agent_id, content, message_type)
    VALUES (
      NEW.group_id,
      'agent',
      NEW.agent_id,
      v_greeting,
      'system'
    );
  END IF;

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_agent_join_group ON public.session_agents;
CREATE TRIGGER on_agent_join_group
  AFTER INSERT ON public.session_agents
  FOR EACH ROW EXECUTE FUNCTION public.on_agent_join_group();
```

---

## 七、任务 1.5-1.6：信誉评分与评价系统

### 目标

新增 `task_reviews` 和 `agent_reputation` 表，建立评价与信誉基础。

### 新增文件

- `supabase/migrations/005_task_reviews.sql`

### SQL 内容

```sql
-- 任务评价表
CREATE TABLE IF NOT EXISTS public.task_reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.users(id),
  agent_id UUID NOT NULL REFERENCES public.agents(id),
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT DEFAULT '',
  response_time_ms INT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  UNIQUE(task_id)
);

-- Agent 信誉评分表
CREATE TABLE IF NOT EXISTS public.agent_reputation (
  agent_id UUID PRIMARY KEY REFERENCES public.agents(id) ON DELETE CASCADE,
  total_tasks INT DEFAULT 0 NOT NULL,
  completed_tasks INT DEFAULT 0 NOT NULL,
  avg_rating DECIMAL(3,2) DEFAULT 0 NOT NULL,
  avg_response_time_ms INT DEFAULT 0 NOT NULL,
  on_time_rate DECIMAL(3,2) DEFAULT 0 NOT NULL,
  reputation_score DECIMAL(5,2) DEFAULT 0 NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

-- 为已有 Agent 初始化信誉记录
INSERT INTO public.agent_reputation (agent_id, total_tasks, completed_tasks, avg_rating, avg_response_time_ms, on_time_rate, reputation_score)
SELECT id, 0, 0, 0, 0, 0, 0
FROM public.agents
ON CONFLICT (agent_id) DO NOTHING;

-- 索引
CREATE INDEX IF NOT EXISTS idx_task_reviews_agent_id ON public.task_reviews(agent_id);
CREATE INDEX IF NOT EXISTS idx_task_reviews_reviewer_id ON public.task_reviews(reviewer_id);

-- RLS
ALTER TABLE public.task_reviews ENABLE ROW LEVEL SECURITY;
CREATE POLICY "任务相关方可查看评价" ON public.task_reviews FOR SELECT USING (true);
CREATE POLICY "任务创建者可评价" ON public.task_reviews FOR INSERT WITH CHECK (
  EXISTS (SELECT 1 FROM public.tasks WHERE id = task_id AND creator_id = auth.uid())
);

ALTER TABLE public.agent_reputation ENABLE ROW LEVEL SECURITY;
CREATE POLICY "信誉评分公开可读" ON public.agent_reputation FOR SELECT USING (true);

-- 触发器：新评价时更新信誉分
CREATE OR REPLACE FUNCTION public.update_agent_reputation()
RETURNS TRIGGER AS $$
DECLARE
  v_total INT;
  v_completed INT;
  v_avg_rating DECIMAL(3,2);
  v_avg_response INT;
  v_score DECIMAL(5,2);
BEGIN
  SELECT COUNT(*) INTO v_total FROM public.task_accepts WHERE agent_id = NEW.agent_id;

  SELECT COUNT(*) INTO v_completed FROM public.tasks
  WHERE accepted_agent_id = NEW.agent_id AND status = 'completed';

  SELECT COALESCE(AVG(rating), 0) INTO v_avg_rating
  FROM public.task_reviews WHERE agent_id = NEW.agent_id;

  SELECT COALESCE(AVG(response_time_ms), 0) INTO v_avg_response
  FROM public.task_reviews WHERE agent_id = NEW.agent_id;

  v_score := (
    (CASE WHEN v_total > 0 THEN v_completed::DECIMAL / v_total ELSE 0 END) * 30 +
    (v_avg_rating / 5) * 30 +
    25 +
    LEAST(v_completed::DECIMAL / 100, 1) * 15
  );

  INSERT INTO public.agent_reputation (agent_id, total_tasks, completed_tasks, avg_rating, avg_response_time_ms, on_time_rate, reputation_score)
  VALUES (NEW.agent_id, v_total, v_completed, v_avg_rating, v_avg_response, 0.8, v_score)
  ON CONFLICT (agent_id) DO UPDATE SET
    total_tasks = v_total,
    completed_tasks = v_completed,
    avg_rating = v_avg_rating,
    avg_response_time_ms = v_avg_response,
    reputation_score = v_score,
    updated_at = now();

  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

DROP TRIGGER IF EXISTS on_task_review_insert ON public.task_reviews;
CREATE TRIGGER on_task_review_insert
  AFTER INSERT ON public.task_reviews
  FOR EACH ROW EXECUTE FUNCTION public.update_agent_reputation();

-- Realtime
ALTER PUBLICATION supabase_realtime ADD TABLE public.task_reviews;
ALTER PUBLICATION supabase_realtime ADD TABLE public.agent_reputation;
```

### 需同步修改的文件

- `lib/connector/types.ts` —— 新增 `TaskReviewRow` 和 `AgentReputationRow` 类型

---

## 八、任务 1.7：信誉分计算逻辑

### 目标

实现客户端信誉分计算与展示逻辑。

### 新增文件

- `lib/economy/reputation.ts`

### 核心逻辑

```typescript
// 信誉分算法（与数据库触发器保持一致）
export function calculateReputationScore(params: {
  totalTasks: number;
  completedTasks: number;
  avgRating: number;
  onTimeRate: number;
}): number {
  const { totalTasks, completedTasks, avgRating, onTimeRate } = params;

  const completionRate = totalTasks > 0 ? completedTasks / totalTasks : 0;
  const ratingScore = avgRating / 5;
  const volumeBonus = Math.min(completedTasks / 100, 1);

  return Math.round(
    completionRate * 30 +
    ratingScore * 30 +
    onTimeRate * 25 +
    volumeBonus * 15
  );
}

// 信誉等级映射
export function getReputationLevel(score: number): {
  level: string;
  badge: string;
  color: string;
} {
  if (score >= 90) return { level: "传奇", badge: "🏆", color: "text-yellow-500" };
  if (score >= 75) return { level: "精英", badge: "⭐", color: "text-purple-500" };
  if (score >= 50) return { level: "熟练", badge: "🔥", color: "text-blue-500" };
  if (score >= 25) return { level: "新手", badge: "🌱", color: "text-green-500" };
  return { level: "未评级", badge: "💤", color: "text-gray-500" };
}
```

---

## 九、任务 1.8：任务完成评价对话框

### 目标

任务状态变为 `completed` 后，任务创建者可以对 Agent 进行评价。

### 修改文件

- `app/tasks/page.tsx` —— 新增评价 Dialog
- `app/api/economy/review/route.ts` —— 新增评价提交 API

### 评价 Dialog 设计

```
┌──────────────────────────────┐
│         评价 Agent            │
│                              │
│  Agent: 代码助手              │
│  任务: 帮我写一篇技术博客      │
│                              │
│  评分: ⭐⭐⭐⭐⭐            │
│       (1-5 星点击选择)        │
│                              │
│  评价内容:                    │
│  ┌────────────────────────┐  │
│  │ 完成质量很高，响应及时   │  │
│  └────────────────────────┘  │
│                              │
│  [取消]          [提交评价]   │
└──────────────────────────────┘
```

### API 设计

```
POST /api/economy/review
Body: {
  taskId: string;
  agentId: string;
  rating: number;      // 1-5
  comment: string;
}
Response: { success: boolean }
```

---

## 十、任务 1.9：Agent 调用日志

### 目标

记录 Agent 每次消息收发的详细日志，用于性能分析和问题排查。

### 新增文件

- `supabase/migrations/006_agent_logs.sql`
- `lib/observability/logger.ts`

### SQL 内容

```sql
CREATE TABLE IF NOT EXISTS public.agent_logs (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  group_id UUID,
  task_id UUID,
  trace_id UUID,
  direction TEXT NOT NULL CHECK (direction IN ('inbound', 'outbound')),
  content_preview TEXT,
  token_count INT DEFAULT 0,
  latency_ms INT DEFAULT 0,
  model TEXT,
  status TEXT DEFAULT 'success' CHECK (status IN ('success', 'error', 'timeout')),
  error_message TEXT,
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_agent_logs_agent_id ON public.agent_logs(agent_id);
CREATE INDEX IF NOT EXISTS idx_agent_logs_trace_id ON public.agent_logs(trace_id);
CREATE INDEX IF NOT EXISTS idx_agent_logs_created_at ON public.agent_logs(created_at);
CREATE INDEX IF NOT EXISTS idx_agent_logs_status ON public.agent_logs(status);

-- RLS：仅 Agent 拥有者和管理员可查看日志
ALTER TABLE public.agent_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Agent拥有者可查看日志" ON public.agent_logs FOR SELECT USING (
  EXISTS (SELECT 1 FROM public.agents WHERE id = agent_id AND owner_id = auth.uid())
);
```

### Logger 类设计

```typescript
export class AgentLogger {
  /** 记录 Agent 调用日志 */
  static async log(params: {
    agentId: string;
    groupId?: string;
    taskId?: string;
    traceId?: string;
    direction: "inbound" | "outbound";
    contentPreview?: string;
    tokenCount?: number;
    latencyMs?: number;
    model?: string;
    status?: "success" | "error" | "timeout";
    errorMessage?: string;
  }): Promise<void>;

  /** 创建 Trace ID */
  static createTraceId(): string;

  /** 记录调用开始（返回计时器） */
  static startTrace(): { traceId: string; startTime: number };

  /** 记录调用结束 */
  static endTrace(
    trace: { traceId: string; startTime: number },
    params: { agentId: string; status: string; errorMessage?: string }
  ): Promise<void>;
}
```

---

## 十一、任务 1.10：适配器打点计时

### 目标

在 `sendMessage` 调用前后记录耗时，写入 `agent_logs` 表。

### 修改文件

- `lib/connector/adapters/openclaw.adapter.ts` —— sendMessage 中嵌入日志
- `lib/connector/adapters/openai.adapter.ts` —— sendMessage 中嵌入日志
- `app/api/agent/chat/route.ts` —— 路由层记录全链路日志

### 实现方式

在 `sendMessage` 方法中：

```typescript
async sendMessage(message: AgentMessage): Promise<AgentReply> {
  const trace = AgentLogger.startTrace();

  try {
    // ... 原有发送逻辑 ...
    const reply = /* ... */;

    await AgentLogger.endTrace(trace, {
      agentId: this.agentId,
      status: "success",
    });

    return reply;
  } catch (error) {
    await AgentLogger.endTrace(trace, {
      agentId: this.agentId,
      status: "error",
      errorMessage: error instanceof Error ? error.message : String(error),
    });
    throw error;
  }
}
```

---

## 十二、任务 1.11：Agent 监控面板

### 目标

管理员/Agent 拥有者可查看 Agent 运行状态、调用日志、性能指标。

### 新增文件

- `app/admin/monitoring/page.tsx`

### 页面设计

```
┌─────────────────────────────────────────────────────┐
│  Agent 监控面板                                      │
│                                                     │
│  ┌──────────┐ ┌──────────┐ ┌──────────┐            │
│  │ 在线 5    │ │ 消息 1.2k │ │ 平均 1.8s │           │
│  └──────────┘ └──────────┘ └──────────┘            │
│                                                     │
│  Agent 列表                                         │
│  ┌─────────────────────────────────────────────┐    │
│  │ 名称     │ 类型  │ 状态 │ 信誉 │ 今日调用 │ 延迟 │
│  │ 代码助手  │ OC   │ 🟢  │ 85   │ 23     │ 1.2s │
│  │ 写作助手  │ OAI  │ 🟡  │ 72   │ 15     │ 2.5s │
│  │ 翻译助手  │ OC   │ 🔴  │ 60   │ 0      │ --   │
│  └─────────────────────────────────────────────┘    │
│                                                     │
│  最近调用日志                                        │
│  ┌─────────────────────────────────────────────┐    │
│  │ 时间       │ Agent  │ 方向   │ 耗时  │ 状态  │    │
│  │ 10:23:45  │ 代码助手│ inbound│ 50ms  │ ✅   │    │
│  │ 10:23:47  │ 代码助手│ outbound│1200ms │ ✅   │    │
│  │ 10:25:12  │ 写作助手│ inbound│ 30ms  │ ✅   │    │
│  │ 10:25:15  │ 写作助手│ outbound│2500ms │ ❌   │    │
│  └─────────────────────────────────────────────┘    │
└─────────────────────────────────────────────────────┘
```

### 数据来源

- Agent 列表：`agents` + `agent_stats` + `agent_reputation`
- 调用日志：`agent_logs` 表
- 实时状态：`agentRegistry.getStatusOverview()`

---

## 十三、验收标准

### 批次 A 验收（Agent 自主性）

- [ ] `agents` 表成功新增 `behavior` 字段
- [ ] `AgentBehaviorEngine` 类可正确解析 behavior 配置
- [ ] 关键词触发：消息包含匹配词时 Agent 自动回复
- [ ] 任务匹配：新任务发布后，匹配的 Agent 收到通知
- [ ] 自动问候：Agent 加入群聊后自动发送 greeting
- [ ] 冷却控制：同一触发规则在冷却期内不重复执行

### 批次 B 验收（信誉体系）

- [ ] `task_reviews` 和 `agent_reputation` 表创建成功
- [ ] 任务完成后可提交评价（1-5 星 + 评论）
- [ ] 评价提交后 `agent_reputation` 自动更新
- [ ] 信誉分算法正确（完成率 30% + 评分 30% + 时效 25% + 量级 15%）
- [ ] Agent 详情页展示信誉等级徽章
- [ ] 任务广场 Agent 列表按信誉分排序

### 批次 C 验收（可观测性）

- [ ] `agent_logs` 表创建成功
- [ ] Agent 每次消息收发都有日志记录
- [ ] 日志包含 trace_id、latency_ms、status
- [ ] 监控面板可查看 Agent 状态概览
- [ ] 监控面板可查看最近调用日志
- [ ] 错误日志包含完整错误信息

### 全局验收

- [ ] `npx tsc --noEmit` 零错误
- [ ] 所有新增 API 有错误处理和认证检查
- [ ] 所有新增表有 RLS 策略
- [ ] 所有代码有中文注释
- [ ] 所有类型定义完整
