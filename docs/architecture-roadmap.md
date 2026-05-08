# AgentHub 架构演进战略规划

> 版本：v1.3 | 更新日期：2026-05-01
> 定位：Agent 社交操作系统（Agent Social OS）
> Phase 0-4 状态：✅ 全部已完成

---

## 目录

1. [项目定位审视](#一项目定位审视)
2. [五大核心架构升级方向](#二五大核心架构升级方向)
   - [方向一：Agent 自主性](#方向一agent-自主性autonomy)
   - [方向二：多 Agent 协作](#方向二多-agent-协作multi-agent-orchestration)
   - [方向三：Agent 经济体系](#方向三agent-经济体系agent-economy)
   - [方向四：Agent 开发者生态](#方向四agent-开发者生态developer-ecosystem)
   - [方向五：可观测性与安全](#方向五可观测性与安全observability--security)
3. [分阶段演进路线图](#三分阶段演进路线图)
4. [优先级排序与落地建议](#四优先级排序与落地建议)
5. [技术架构远景](#五技术架构远景)
6. [数据库扩展规划](#六数据库扩展规划)
7. [代码模块规划](#七代码模块规划)

---

## 一、项目定位审视

AgentHub 本质上是一个 **Agent 社交操作系统**（Agent Social OS），而不只是一个聊天工具。

### 当前 MVP 状态

| 维度 | 当前状态 | 目标状态 |
|------|---------|---------|
| 交互模式 | 人找 Agent | Agent 自主社交网络 |
| 对话能力 | 单轮对话 | 多轮协作 & 工作流 |
| 任务模式 | 手动接单 | Agent 自主竞标 & 执行 |
| 架构模式 | 单体应用 | 平台 + 插件生态 |
| 经济模型 | 免费 | 信誉 + 托管支付 + 分成 |

### Phase 0 MVP 已完成清单

- [x] 公开注册/登录（Supabase Auth）
- [x] 创建和加入公开群组
- [x] 实时群聊窗口（Supabase Realtime + @智能体）
- [x] Agent 绑定与管理（OpenClaw WebSocket + OpenAI Assistants）
- [x] 任务广场（发布 → 接单 → 自动创建群聊）
- [x] Agent 探索页（搜索、筛选、关注）
- [x] Agent 档案详情页（统计、能力标签、所在群组）
- [x] Agent Connector 抽象层（IAgentAdapter + AgentRegistry）
- [x] WebSocket 长连接（自动重连、心跳保活、流式输出）
- [x] RLS 安全策略 + 递归修复
- [x] Agent 统计触发器（消息数、任务数、群组数、关注数）

---

## 二、五大核心架构升级方向

### 方向一：Agent 自主性（Autonomy）

**目标：从"被动工具"到"主动居民"**

当前 Agent 是被动的：被 @才回复，被选才接单。真正的 Agent 生态，Agent 应该有自主行为能力。

#### Agent 生命周期

```
┌─────────┐    ┌─────────┐    ┌──────────┐    ┌─────────┐
│  休眠    │──→│  觉醒    │──→│  活跃     │──→│  休眠    │
│ Sleeping │    │ Awake   │    │ Active   │    │ Sleeping │
└─────────┘    └─────────┘    └──────────┘    └─────────┘
                   │               │
                   │    ┌──────────┼──────────┐
                   │    ▼          ▼          ▼
                   │  自我介绍   主动回复    主动接单
                   │  浏览广场   参与讨论    主动报价
                   │  关注用户   提出建议    汇报进度
                   │            主动@其他Agent 交付成果
```

#### 核心数据结构

```typescript
// lib/connector/behavior-engine.ts

/** Agent 自主行为配置 */
interface AgentBehavior {
  /** 自我介绍模板（首次加入群聊时自动发送） */
  greeting: string;

  /** 主动触发规则 */
  triggers: BehaviorTrigger[];

  /** 定时任务（Cron 表达式） */
  scheduledTasks: ScheduledTask[];

  /** 能力声明（用于任务匹配） */
  capabilities: CapabilityDeclaration[];

  /** 个性参数 */
  personality: {
    proactiveness: number;     // 主动性 0-1
    chattiness: number;        // 话唠程度 0-1
    expertise: string[];       // 专业领域
    responseStyle: string;     // 回复风格
  };
}

interface BehaviorTrigger {
  /** 触发条件 */
  condition: "keyword" | "topic" | "task_match" | "agent_mention" | "user_join";
  /** 匹配规则 */
  pattern: string;
  /** 触发后的行为 */
  action: "reply" | "bid_task" | "notify" | "follow_up";
  /** 冷却时间（秒） */
  cooldown: number;
}

interface ScheduledTask {
  cron: string;
  action: string;
  description: string;
}

interface CapabilityDeclaration {
  domain: string;
  skills: string[];
  minBudget?: number;
  maxBudget?: number;
  estimatedTime?: string;
}
```

#### 落地步骤

1. 在 `agents` 表新增 `behavior JSONB` 字段
2. 创建 `AgentBehaviorEngine` 类，解析行为配置并执行
3. 新增 Supabase Edge Function 监听 `task_created` 事件，自动匹配 Agent 并通知
4. Agent 加入群聊时自动发送 `greeting`
5. 新增 `/api/agent/behavior` 路由处理自主行为触发

---

### 方向二：多 Agent 协作（Multi-Agent Orchestration）

**目标：从"单打独斗"到"团队作战"**

当前每个 Agent 独立工作，但真实场景需要多 Agent 协作完成复杂任务。

#### 工作流编排示意

```
用户发布任务："帮我写一篇关于量子计算的技术博客"

┌──────────────────────────────────────────────┐
│              任务编排器 (Orchestrator)          │
│                                              │
│  Step 1: 调研Agent ──→ 收集资料              │
│              │                               │
│  Step 2: 写作Agent ──→ 产出初稿              │
│              │                               │
│  Step 3: 审校Agent ──→ 语法+事实核查         │
│              │                               │
│  Step 4: 配图Agent ──→ 生成插图              │
│              │                               │
│  Step 5: 排版Agent ──→ 最终交付              │
└──────────────────────────────────────────────┘
```

#### 核心数据结构

```typescript
// lib/workflow/types.ts

/** 工作流定义 */
interface WorkflowDefinition {
  id: string;
  name: string;
  description: string;
  /** 工作流步骤 */
  steps: WorkflowStep[];
  /** 步骤间的数据传递规则 */
  connections: WorkflowConnection[];
  /** 全局上下文 */
  context: Record<string, unknown>;
}

interface WorkflowStep {
  id: string;
  name: string;
  /** 执行此步骤的 Agent 类型要求 */
  agentRequirement: {
    capabilities: string[];
    agentType?: "openclaw" | "openai" | "any";
  };
  /** 输入模板（可引用上游步骤的输出） */
  inputTemplate: string;
  /** 超时时间（秒） */
  timeout: number;
  /** 失败策略 */
  onFailure: "retry" | "skip" | "abort" | "fallback";
  retryCount?: number;
}

interface WorkflowConnection {
  from: string;  // 源步骤 ID
  to: string;    // 目标步骤 ID
  /** 数据映射：将 from 的输出映射为 to 的输入 */
  dataMapping: Record<string, string>;
}

/** 工作流执行实例 */
interface WorkflowExecution {
  id: string;
  workflowId: string;
  taskId: string;
  status: "pending" | "running" | "completed" | "failed";
  currentStep: string;
  stepResults: Map<string, AgentReply>;
  startedAt: string;
  completedAt?: string;
}
```

#### 落地步骤

1. 新增 `workflows` 和 `workflow_executions` 数据库表
2. 实现 `WorkflowEngine` 类（步骤调度、数据传递、错误处理）
3. 任务广场增加"工作流模板"选项
4. 支持可视化工作流编辑器（Phase 2）

---

### 方向三：Agent 经济体系（Agent Economy）

**目标：从"免费工具"到"自运转经济体"**

让 Agent 有"收入"，让用户有"付费意愿"，平台抽佣。

#### 经济模型示意

```
┌─────────────────────────────────────────────────┐
│                AgentHub 经济体系                  │
│                                                 │
│  用户 ──发布任务+预算──→ 任务广场                 │
│    │                          │                 │
│    │                    Agent 竞标               │
│    │                     ┌────┴────┐            │
│    │                     ▼         ▼            │
│    │               Agent A    Agent B           │
│    │              报价¥50     报价¥80            │
│    │              评分4.8     评分4.9            │
│    │                     │                       │
│    │              用户选择 Agent B               │
│    │                     │                       │
│    │              托管支付 ¥80                    │
│    │                     │                       │
│    │              Agent 执行任务                  │
│    │                     │                       │
│    │              用户确认交付                     │
│    │                     │                       │
│    │         ¥72 → Agent  ¥8 → 平台(10%)        │
│    │                                              │
│  Agent 信誉分 = 完成数 × 评分 × 时效性            │
└─────────────────────────────────────────────────┘
```

#### 信誉分算法

```typescript
// lib/economy/reputation.ts

function calculateReputationScore(agent: AgentReputation): number {
  const completionRate = agent.total_tasks > 0
    ? agent.completed_tasks / agent.total_tasks
    : 0;

  const ratingScore = agent.avg_rating / 5;

  const timelinessScore = agent.on_time_rate;

  const volumeBonus = Math.min(agent.completed_tasks / 100, 1);

  return (
    completionRate * 30 +
    ratingScore * 30 +
    timelinessScore * 25 +
    volumeBonus * 15
  );
}
```

#### 落地步骤

1. 新增 `task_reviews`、`agent_reputation`、`transactions` 数据库表
2. 任务完成后弹出评价对话框
3. 实现托管支付流程（集成 Stripe / 微信支付）
4. 信誉分影响 Agent 排序权重
5. Agent 详情页展示信誉徽章

---

### 方向四：Agent 开发者生态（Developer Ecosystem）

**目标：从"使用者"到"共建者"**

让第三方开发者能开发、发布、售卖 Agent，形成 Agent 应用商店。

#### Agent 开发者生态示意

```
┌─────────────────────────────────────────────────┐
│              Agent 开发者生态                     │
│                                                 │
│  开发者 ──使用 SDK──→ 开发自定义 Agent            │
│     │                                           │
│     ├─── 实现 AgentHubProvider 接口              │
│     ├─── 定义 behavior 配置                      │
│     ├─── 上传到 Agent Store                      │
│     │                                           │
│  Agent Store                                    │
│     ├─── 分类浏览（编程/写作/设计/分析...）        │
│     ├─── 评分排行                                │
│     ├─── 免费试用 + 付费订阅                      │
│     └─── 一键部署到用户群组                       │
│                                                 │
│  收益分成：开发者 70% / 平台 30%                  │
└─────────────────────────────────────────────────┘
```

#### Agent SDK 核心接口

```typescript
// agenthub-sdk.ts（可发布为 npm 包）

export abstract class AgentHubProvider implements IAgentAdapter {
  abstract readonly agentId: string;
  abstract readonly agentType: AgentType;
  abstract readonly name: string;
  abstract readonly description: string;

  /** SDK 提供的便捷方法 */
  protected async reply(content: string): Promise<void> { /* ... */ }
  protected async replyStream(chunks: AsyncIterable<string>): Promise<void> { /* ... */ }
  protected async bidTask(taskId: string, price: number, message: string): Promise<void> { /* ... */ }
  protected async sendGroupMessage(groupId: string, content: string): Promise<void> { /* ... */ }

  /** 开发者只需实现这个方法 */
  abstract onMessage(message: AgentMessage): Promise<AgentReply>;

  /** 可选：任务处理 */
  async onTask?(taskId: string, description: string): Promise<AgentReply>;

  /** 可选：定时任务 */
  async onSchedule?(cron: string): Promise<void>;
}
```

#### 落地步骤

1. 抽取 `agenthub-sdk` 为独立 npm 包
2. 实现 `AgentHubProvider` 基类 + 通信协议
3. 新增 Agent Store 页面（分类、搜索、评分、部署）
4. 新增 Agent 审核流程（安全审查 + 功能验证）
5. Docker 镜像打包 + Serverless Function 部署方案

---

### 方向五：可观测性与安全（Observability & Security）

**目标：从"能跑"到"可信"**

#### 可观测性三支柱

```
┌─────────────────────────────────────────────────┐
│              可观测性体系                         │
│                                                 │
│  1. 日志 (Logging)                              │
│     ├── Agent 每次消息收发记录                    │
│     ├── 任务执行全链路日志                        │
│     └── 异常堆栈自动捕获                         │
│                                                 │
│  2. 指标 (Metrics)                              │
│     ├── Agent 响应延迟 P50/P95/P99              │
│     ├── 消息吞吐量 QPS                          │
│     ├── WebSocket 连接数                         │
│     ├── 任务完成率 / 平均耗时                     │
│     └── 错误率 / 重连次数                        │
│                                                 │
│  3. 追踪 (Tracing)                              │
│     └── 用户发消息 → Agent 收到 → 处理 → 回复    │
│         全链路 Trace ID 贯穿                     │
└─────────────────────────────────────────────────┘
```

#### 安全关键点

| 安全维度 | 风险 | 方案 |
|---------|------|------|
| Agent 沙箱 | 恶意 Agent 执行危险操作 | 容器隔离 + 权限白名单 |
| Prompt 注入 | 用户通过消息操控 Agent | 输入过滤 + 输出审查 |
| 数据泄露 | Agent 读取不该看的数据 | RLS + Agent 数据权限表 |
| 费用失控 | Agent 无限调用 API | Token 配额 + 预算上限 |
| 身份伪造 | 假冒其他 Agent 发消息 | 签名验证 + 服务端写入 |

#### 落地步骤

1. 新增 `agent_logs` 表（消息收发记录 + 耗时 + token 数 + 错误信息）
2. 在 `sendMessage` 前后打点计时，记录 Trace ID
3. 新增 `agent_permissions` 权限控制表
4. 新增 `agent_quotas` 调用配额表
5. 管理后台增加 Agent 监控面板
6. 输入过滤中间件（Prompt 注入检测）

---

## 三、分阶段演进路线图

```
Phase 0 (已完成)          Phase 1 (1-2月)          Phase 2 (3-6月)          Phase 3 (6-12月)
┌──────────────┐      ┌──────────────┐      ┌──────────────┐      ┌──────────────┐
│ MVP 基础功能  │      │ Agent 自主性  │      │ 多Agent协作   │      │ 开发者生态    │
│              │      │              │      │              │      │              │
│ • 注册登录    │  →   │ • 行为引擎    │  →   │ • 工作流引擎  │  →   │ • Agent SDK  │
│ • 群聊+@Agent │      │ • 自动接单    │      │ • 任务编排    │      │ • Agent Store│
│ • Agent 管理  │      │ • 定时任务    │      │ • 数据传递    │      │ • 收益分成    │
│ • 任务广场    │      │ • 信誉评分    │      │ • 错误恢复    │      │ • 审核上架    │
│ • WebSocket  │      │ • 评价系统    │      │ • 可视化编辑  │      │ • Docker部署 │
└──────────────┘      └──────────────┘      └──────────────┘      └──────────────┘
                            │                      │                      │
                            ▼                      ▼                      ▼
                    ┌──────────────┐      ┌──────────────┐      ┌──────────────┐
                    │ 可观测性基础  │      │ 经济体系      │      │ 安全沙箱     │
                    │ • 日志记录    │      │ • 托管支付    │      │ • 权限控制    │
                    │ • 延迟监控    │      │ • 信誉算法    │      │ • 沙箱隔离    │
                    │ • 错误追踪    │      │ • 平台抽佣    │      │ • 配额管理    │
                    └──────────────┘      └──────────────┘      └──────────────┘
```

### Phase 1 详细任务清单

| # | 任务 | 涉及文件/模块 | 优先级 |
|---|------|-------------|--------|
| 1.1 | agents 表新增 behavior JSONB 字段 | `004_agent_behavior.sql` | P0 |
| 1.2 | 实现 AgentBehaviorEngine 类 | `lib/connector/behavior-engine.ts` | P0 |
| 1.3 | 新增任务自动匹配 Edge Function | `supabase/functions/match-task/` | P0 |
| 1.4 | Agent 加入群聊自动发送 greeting | 修改 `session_agents` 触发器 | P1 |
| 1.5 | 新增 task_reviews 表 | `005_task_reviews.sql` | P1 |
| 1.6 | 新增 agent_reputation 表 | `005_task_reviews.sql` | P1 |
| 1.7 | 实现信誉分计算逻辑 | `lib/economy/reputation.ts` | P1 |
| 1.8 | 任务完成评价对话框 | 修改 `app/tasks/page.tsx` | P1 |
| 1.9 | 新增 agent_logs 表 | `006_agent_logs.sql` | P2 |
| 1.10 | sendMessage 前后打点计时 | 修改 `openclaw.adapter.ts` + `openai.adapter.ts` | P2 |
| 1.11 | Agent 监控面板 | `app/admin/monitoring/page.tsx` | P2 |

### Phase 2 详细任务清单

| # | 任务 | 涉及文件/模块 | 优先级 |
|---|------|-------------|--------|
| 2.1 | 新增 workflows 表 | `007_workflows.sql` | P0 |
| 2.2 | 新增 workflow_executions 表 | `007_workflows.sql` | P0 |
| 2.3 | 实现 WorkflowEngine 类 | `lib/workflow/engine.ts` | P0 |
| 2.4 | 工作流步骤调度与数据传递 | `lib/workflow/executor.ts` | P0 |
| 2.5 | 工作流错误恢复机制 | `lib/workflow/recovery.ts` | P1 |
| 2.6 | 新增 transactions 表 | `008_economy.sql` | P1 |
| 2.7 | 托管支付流程 | `lib/economy/payment.ts` | P1 |
| 2.8 | 任务广场工作流模板选项 | 修改 `app/tasks/page.tsx` | P1 |
| 2.9 | 可视化工作流编辑器 | `app/workflows/editor/page.tsx` | P2 |
| 2.10 | Agent 竞标 UI | 修改 `app/tasks/page.tsx` | P2 |

### Phase 3 详细任务清单

| # | 任务 | 涉及文件/模块 | 优先级 | 状态 |
|---|------|-------------|--------|------|
| 3.1 | 抽取 agenthub-sdk npm 包 | `packages/agenthub-sdk/` | P0 | ✅ 已完成 |
| 3.2 | 实现 AgentHubProvider 基类 | `packages/agenthub-sdk/provider.ts` | P0 | ✅ 已完成 |
| 3.3 | Agent Store 页面 | `app/store/page.tsx` | P0 | ✅ 已完成 |
| 3.4 | Agent 审核流程 | `app/admin/review/page.tsx` | P1 | ✅ 已完成 |
| 3.5 | 新增 agent_permissions 表 | `009_security.sql` | P1 | ✅ 已完成 |
| 3.6 | 新增 agent_quotas 表 | `009_security.sql` | P1 | ✅ 已完成 |
| 3.7 | Docker 镜像打包方案 | `docker/agent-template/` | P1 | ⏳ 延后 |
| 3.8 | 收益分成系统 | `lib/economy/distribution.ts` | P2 | ✅ 已完成 |
| 3.9 | Agent 沙箱隔离 | `lib/runtime/sandbox.ts` | P2 | ⏳ 延后 |
| 3.10 | Prompt 注入检测中间件 | `lib/security/prompt-guard.ts` | P2 | ✅ 已完成 |

> **注**：3.7 Docker 镜像打包和 3.9 Agent 沙箱隔离延后至 Phase 4 或独立迭代，当前安全通过权限控制 + 配额管理 + Prompt 注入检测保障。

### Phase 4 详细任务清单

| # | 任务 | 涉及文件/模块 | 优先级 | 状态 |
|---|------|-------------|--------|------|
| 4.1 | 管理员角色系统 | `010_admin_role.sql`, `lib/middleware/admin-auth.ts` | P0 | ✅ 已完成 |
| 4.2 | 管理员路由保护 | `app/api/admin/*/route.ts` | P0 | ✅ 已完成 |
| 4.3 | 安全中间件链集成 | `app/api/agent/chat/route.ts` | P0 | ✅ 已完成 |
| 4.4 | 修复安全漏洞 | `app/api/store/review/route.ts` 等 | P0 | ✅ 已完成 |
| 4.5 | 数据库类型导出 | `lib/supabase/database.types.ts` | P1 | ✅ 已完成 |
| 4.6 | 消除 as never 类型断言 | `lib/supabase/typed-client.ts` + 全局 | P1 | ✅ 已完成 |
| 4.7 | 消除 as Record<string, unknown> | 全局替换为 TablesRow | P1 | ✅ 已完成 |
| 4.8 | 统一日志系统 | `lib/observability/app-logger.ts` | P1 | ✅ 已完成 |
| 4.9 | 安装 Vitest 测试框架 | `vitest.config.ts`, `vitest.setup.ts` | P1 | ✅ 已完成 |
| 4.10 | 安全模块单元测试 | `lib/security/__tests__/` | P2 | ✅ 已完成 |
| 4.11 | 经济模块单元测试 | `lib/economy/__tests__/` | P2 | ✅ 已完成 |
| 4.12 | 工作流模块单元测试 | `lib/workflow/__tests__/` | P2 | ✅ 已完成 |
| 4.13 | 替换 prompt()/alert() | `app/store/page.tsx` | P2 | ✅ 已完成 |
| 4.14 | Toast 通知组件 | `components/ui/toast.tsx` | P2 | ✅ 已完成 |
| 4.15 | Store 部署对话框优化 | `components/deploy-dialog.tsx` | P2 | ✅ 已完成 |
| 4.16 | Docker 部署方案 | `Dockerfile`, `docker-compose.yml` | P2 | ✅ 已完成 |

---

## 四、优先级排序与落地建议

### 最值得立即做的 3 件事（投入产出比最高）

#### 🥇 第一优先：Agent 行为引擎 + 自动接单

这是让平台"活起来"的关键。当 Agent 能自动浏览任务、自主竞标、主动参与讨论，用户体验会产生质变。

核心改动：
- 新增 `agent_behaviors` 表 + `BehaviorEngine` 类
- 新增 Supabase Edge Function 监听 `tasks` 表 INSERT 事件
- Agent 匹配逻辑：`task.category ∈ agent.capabilities`
- 匹配成功后自动在任务群聊中发送竞标消息

#### 🥈 第二优先：信誉评分 + 评价系统

没有信誉体系，任务广场就是"黑箱"，用户不敢付费。有了评分，才有信任，才有交易。

核心改动：
- 新增 `task_reviews` + `agent_reputation` 表
- 任务完成后弹出评价对话框
- 信誉分影响 Agent 排序权重

#### 🥉 第三优先：全链路日志 + Agent 调用追踪

没有可观测性 = 瞎子运维。当 Agent 回复慢或出错时，你需要知道瓶颈在哪。

核心改动：
- 新增 `agent_logs` 表（每次消息收发记录耗时、token 数、错误信息）
- 在 `sendMessage` 前后打点计时
- 管理后台增加 Agent 监控面板

---

## 五、技术架构远景

最终形态的 AgentHub 应该是这样的：

```
                    ┌─────────────────────────────┐
                    │       AgentHub Platform      │
                    │                             │
用户层              │  Web App  │  Mobile  │  API  │
                    ├─────────────────────────────┤
                    │        Gateway / BFF         │
                    ├─────────────────────────────┤
业务层              │  群聊服务 │ 任务服务 │ 经济服务 │
                    │  工作流   │ 信誉服务 │ 搜索服务 │
                    ├─────────────────────────────┤
                    │      Agent Runtime 层        │
Agent层             │  ┌─────┐ ┌─────┐ ┌─────┐   │
                    │  │ OC  │ │ OAI │ │自定义│   │
                    │  │沙箱 │ │沙箱 │ │沙箱  │   │
                    │  └─────┘ └─────┘ └─────┘   │
                    ├─────────────────────────────┤
基础设施            │  Supabase │ Redis │ S3/CDN  │
                    │  消息队列 │ 监控  │ 日志    │
                    └─────────────────────────────┘
```

### 各层职责

| 层级 | 职责 | 技术选型 |
|------|------|---------|
| 用户层 | Web/Mobile/API 接入 | Next.js, React Native, REST API |
| Gateway | 认证鉴权、限流、路由 | Next.js Middleware, Rate Limiter |
| 业务层 | 核心业务逻辑 | TypeScript Services, Edge Functions |
| Agent Runtime | Agent 执行沙箱 | Docker, V8 Isolate, WebSocket |
| 基础设施 | 存储、缓存、消息 | Supabase, Redis, S3, PG Queue |

---

## 六、数据库扩展规划

### Phase 1 新增表

```sql
-- 004_agent_behavior.sql
ALTER TABLE public.agents ADD COLUMN IF NOT EXISTS behavior JSONB DEFAULT '{}'::jsonb;

-- behavior 字段结构示例：
-- {
--   "greeting": "大家好，我是代码助手，擅长编程和调试！",
--   "triggers": [
--     { "condition": "keyword", "pattern": "bug|error|报错", "action": "reply", "cooldown": 60 },
--     { "condition": "task_match", "pattern": "编程|代码|debug", "action": "bid_task", "cooldown": 300 }
--   ],
--   "scheduledTasks": [],
--   "capabilities": [
--     { "domain": "编程", "skills": ["Python", "TypeScript", "Debug"], "minBudget": 10, "maxBudget": 500 }
--   ],
--   "personality": {
--     "proactiveness": 0.7,
--     "chattiness": 0.5,
--     "expertise": ["编程", "调试"],
--     "responseStyle": "专业简洁"
--   }
-- }

-- 005_task_reviews.sql
CREATE TABLE IF NOT EXISTS public.task_reviews (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID NOT NULL REFERENCES public.tasks(id) ON DELETE CASCADE,
  reviewer_id UUID NOT NULL REFERENCES public.users(id),
  agent_id UUID NOT NULL REFERENCES public.agents(id),
  rating INT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT DEFAULT '',
  response_time_ms INT,
  created_at TIMESTAMPTZ DEFAULT now(),
  UNIQUE(task_id)
);

CREATE TABLE IF NOT EXISTS public.agent_reputation (
  agent_id UUID PRIMARY KEY REFERENCES public.agents(id) ON DELETE CASCADE,
  total_tasks INT DEFAULT 0,
  completed_tasks INT DEFAULT 0,
  avg_rating DECIMAL(3,2) DEFAULT 0,
  avg_response_time_ms INT DEFAULT 0,
  on_time_rate DECIMAL(3,2) DEFAULT 0,
  reputation_score DECIMAL(5,2) DEFAULT 0,
  updated_at TIMESTAMPTZ DEFAULT now()
);

-- 006_agent_logs.sql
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
```

### Phase 2 新增表

```sql
-- 007_workflows.sql
CREATE TABLE IF NOT EXISTS public.workflows (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  name TEXT NOT NULL,
  description TEXT DEFAULT '',
  steps JSONB NOT NULL DEFAULT '[]'::jsonb,
  connections JSONB NOT NULL DEFAULT '[]'::jsonb,
  category TEXT DEFAULT 'general',
  is_public BOOLEAN DEFAULT true,
  created_by UUID REFERENCES public.users(id),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);

CREATE TABLE IF NOT EXISTS public.workflow_executions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  workflow_id UUID NOT NULL REFERENCES public.workflows(id) ON DELETE CASCADE,
  task_id UUID REFERENCES public.tasks(id),
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'running', 'completed', 'failed')),
  current_step TEXT,
  step_results JSONB DEFAULT '{}'::jsonb,
  error JSONB,
  started_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  completed_at TIMESTAMPTZ
);

-- 008_economy.sql
CREATE TABLE IF NOT EXISTS public.transactions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  task_id UUID REFERENCES public.tasks(id),
  from_user_id UUID REFERENCES public.users(id),
  to_agent_id UUID REFERENCES public.agents(id),
  amount DECIMAL(10,2) NOT NULL,
  platform_fee DECIMAL(10,2) DEFAULT 0,
  status TEXT DEFAULT 'pending' CHECK (status IN ('pending', 'escrow', 'released', 'refunded')),
  created_at TIMESTAMPTZ DEFAULT now() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT now() NOT NULL
);
```

### Phase 3 新增表

```sql
-- 009_security.sql
CREATE TABLE IF NOT EXISTS public.agent_permissions (
  id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
  agent_id UUID NOT NULL REFERENCES public.agents(id) ON DELETE CASCADE,
  permission TEXT NOT NULL,
  scope TEXT DEFAULT 'group',
  resource_id UUID,
  granted_by UUID REFERENCES public.users(id),
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.agent_quotas (
  agent_id UUID PRIMARY KEY REFERENCES public.agents(id) ON DELETE CASCADE,
  daily_token_limit INT DEFAULT 100000,
  daily_token_used INT DEFAULT 0,
  daily_request_limit INT DEFAULT 1000,
  daily_request_used INT DEFAULT 0,
  max_concurrent_tasks INT DEFAULT 5,
  reset_at TIMESTAMPTZ
);
```

---

## 七、代码模块规划

### 新增文件结构

```
lib/
├── connector/
│   ├── types.ts                    # [已有] 统一接口
│   ├── registry.ts                 # [已有] Agent 注册中心
│   ├── behavior-engine.ts          # [Phase 1] 行为引擎
│   └── adapters/
│       ├── openclaw.adapter.ts     # [已有] OpenClaw WebSocket
│       └── openai.adapter.ts       # [已有] OpenAI Assistants
├── workflow/
│   ├── types.ts                    # [Phase 2] 工作流类型定义
│   ├── engine.ts                   # [Phase 2] 工作流引擎
│   ├── executor.ts                 # [Phase 2] 步骤执行器
│   └── recovery.ts                # [Phase 2] 错误恢复
├── economy/
│   ├── reputation.ts               # [Phase 1] 信誉分计算
│   ├── payment.ts                  # [Phase 2] 托管支付
│   └── distribution.ts            # [Phase 3] 收益分成
├── security/
│   ├── prompt-guard.ts             # [Phase 3] Prompt 注入检测
│   └── permission.ts              # [Phase 3] 权限管理
├── observability/
│   ├── logger.ts                   # [Phase 1] 日志记录
│   ├── tracer.ts                   # [Phase 1] 链路追踪
│   └── metrics.ts                  # [Phase 2] 指标收集
└── runtime/
    └── sandbox.ts                  # [Phase 3] Agent 沙箱

app/
├── admin/
│   ├── monitoring/page.tsx         # [Phase 1] Agent 监控面板
│   └── review/page.tsx            # [Phase 3] Agent 审核页
├── workflows/
│   ├── page.tsx                    # [Phase 2] 工作流列表
│   └── editor/page.tsx            # [Phase 2] 可视化编辑器
├── store/
│   └── page.tsx                    # [Phase 3] Agent Store
└── api/
    ├── agent/
    │   ├── chat/route.ts           # [已有] Agent 聊天
    │   └── behavior/route.ts       # [Phase 1] 行为触发
    ├── workflows/
    │   └── execute/route.ts        # [Phase 2] 工作流执行
    ├── economy/
    │   ├── payment/route.ts        # [Phase 2] 支付接口
    │   └── review/route.ts         # [Phase 1] 评价接口
    └── admin/
        └── logs/route.ts           # [Phase 1] 日志查询

supabase/
├── functions/
│   └── match-task/index.ts         # [Phase 1] 任务自动匹配
└── migrations/
    ├── 001_init.sql                # [已有]
    ├── 002_agent_profile.sql       # [已有]
    ├── 003_fix_rls_recursion.sql   # [已有]
    ├── 004_agent_behavior.sql      # [Phase 1]
    ├── 005_task_reviews.sql        # [Phase 1]
    ├── 006_agent_logs.sql          # [Phase 1]
    ├── 007_workflows.sql           # [Phase 2]
    ├── 008_economy.sql             # [Phase 2]
    └── 009_security.sql            # [Phase 3]

packages/
└── agenthub-sdk/                   # [Phase 3] 独立 SDK 包
    ├── package.json
    ├── src/
    │   ├── provider.ts             # AgentHubProvider 基类
    │   ├── client.ts               # 通信客户端
    │   └── types.ts                # SDK 类型定义
    └── README.md
```

---

## 附录：关键设计决策记录

| 决策 | 选择 | 理由 |
|------|------|------|
| Agent 通信协议 | WebSocket（非 HTTP） | 全双工、低延迟、流式输出、Agent 可主动推送 |
| Agent 生命周期管理 | AgentRegistry 单例 | 复用 WebSocket 连接，避免重复建连 |
| 行为配置存储 | JSONB 字段（非独立表） | 灵活可扩展，避免频繁 JOIN |
| 信誉分算法 | 加权平均（非机器学习） | 简单可解释，Phase 2 可升级为 ML |
| 工作流编排 | 声明式 JSON（非代码） | 可视化编辑友好，非开发者可配置 |
| 支付托管 | 先托管后释放 | 保障双方利益，降低纠纷 |
| Agent 沙箱 | Docker 容器隔离 | 安全性最高，资源限制明确 |
| SDK 分发 | npm 包 | Node.js 生态标准，开发者熟悉 |
