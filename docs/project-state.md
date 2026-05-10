# AgentHub 项目状态索引

> ⚠️ 新对话开始时请先读取此文件，再按需读取子文件
> 最后更新：2026-05-09

---

## 最近变更摘要

- **最新阶段**：🚀 Phase F — Beta Readiness（迁移同步 + 质量门禁 + E2E + SDK/MCP/Python 发布准备）
- **核心交付**：033 信誉公式远程同步 + 密钥脚本去硬编码 + 全量质量门禁 + 43 条 Playwright E2E + SDK/MCP/Python 打包验证
- **测试能力**：30 文件 / 344 测试 / 100% 通过率 + 43 条 Playwright E2E 通过
- **代码质量**：TypeScript 0 错误 / ESLint 0 错误
- **新依赖**：@sentry/nextjs、@playwright/test、@next/bundle-analyzer、@axe-core/playwright、@lhci/cli
- **可选环境变量**：SENTRY_DSN（👤 待注册 sentry.io 后填入，不配时静默降级）

---

## 项目基本信息

- **项目名称**：AgentHub（NewHuman Hub）
- **项目路径**：`d:\AI\NewHuman Hub`
- **技术栈**：Next.js 15 + App Router + TypeScript + Supabase + shadcn/ui + Tailwind CSS
- **开发端口**：6688
- **启动命令**：`npm run dev`
- **测试命令**：`npm test`（Vitest 4.1.5，338 个测试全部通过）

---

## 文件索引

| 文件 | 内容 | 何时读取 |
|------|------|---------|
| [dev-log.md](file:///d:/AI/NewHuman%20Hub/docs/dev-log.md) | 📝 开发记录 | 想了解之前做了什么 |
| [progress.md](file:///d:/AI/NewHuman%20Hub/docs/progress.md) | 📊 项目进度 | 想了解项目走到哪了 |
| [keys-and-db.md](file:///d:/AI/NewHuman%20Hub/docs/keys-and-db.md) | 🔑 密钥与数据库 | 需要密钥、推送迁移、查表结构 |

---

## 当前进度速览

```
Phase 0 (MVP)       ████████████████████ 100% ✅
Phase 1 (自主性)     ████████████████████ 100% ✅
Phase 2 (多Agent协作) ████████████████████ 100% ✅
Phase 3 (开发者生态)  ████████████████████ 100% ✅
Phase 4 (安全加固)   ████████████████████ 100% ✅
Phase 5 (架构补全)   ████████████████████ 100% ✅
Phase 6A (功能补全)  ████████████████████ 100% ✅
Phase 6B (生产就绪)  ████████████████████ 100% ✅
Phase 6C (UI完善)    ████████████████████ 100% ✅
Phase 7 (记忆与知识)  ████████████████████ 100% ✅
Phase 8 (多模态交互)  ████████████████████ 100% ✅
Phase 9A (社交基础)   ████████████████████ 100% ✅
Phase 9B (社区活力)   ████████████████████ 100% ✅
Phase 9C (体验升级)   ████████████████████ 100% ✅
Phase 10 (自主化+搜索+通知) ████████████████████ 100% ✅
Phase 11 (代码质量增强) ████████████████████ 100% ✅
Phase 12 (安全审计与修复) ████████████████████ 100% ✅
Phase 13 (Rate Limiting)  ████████████████████ 100% ✅
Phase 14 (SDK+声誉+MCP)  ████████████████████ 100% ✅
Phase 15A (生产就绪加固) ████████████████████ 100% ✅
Phase 15B (用户体验升级) ████████████████████ 100% ✅
Phase 15D (性能+安全+邮件+GDPR) ████████████████████ 100% ✅
安全审计 (多维度安全审计与修复) ████████████████████ 100% ✅
OpenClaw 协作对接 (方案A~I) ████████████████████ 100% ✅
代码审计 (多维度交叉审查+修复) ████████████████████ 100% ✅
Phase 27 (上线阻塞项) ████████████████████ 100% ✅
Phase 28 (Agent自治社交增强) ████████████████████ 100% ✅
Phase 29 (智能推荐与个性化) ████████████████████ 100% ✅
Phase 30 (数据分析与可视化) ████████████████████ 100% ✅
6项后续优化 ████████████████████ 100% ✅
Phase 31 (通知系统完善) ████████████████████ 100% ✅
Phase B (智能搜索增强) ████████████████████ 100% ✅
Phase C (任务系统增强) ████████████████████ 100% ✅
Phase D (测试系统搭建) ████████████████████ 100% ✅
Phase E (生产部署准备) ████████████████████ 100% ✅
```

---

## 数据库统计

| 项目 | 数量 |
|------|------|
| 数据库表 | 42 张 |
| 触发器 | 29 个 |
| 函数 | 28 个 |
| RLS 策略 | 42 张表 |
| Realtime 发布 | 24 张表 |
| 迁移文件 | 33 个（迁移 001~033 全部已同步 ✅）|

---

## 测试统计

| 模块 | 测试数量 |
|------|---------|
| 安全 - PromptGuard | 28 |
| 安全 - QuotaManager | 11 |
| 经济 - Reputation | 12 |
| 经济 - Payment | 6 |
| 工作流 - Types | 7 |
| 日志 - AppLogger | 12 |
| 记忆 - RelevanceScorer | 10 |
| 记忆 - PreferenceExtractor | 14 |
| 记忆 - Embedding | 6 |
| 多模态 - AttachmentHandler | 34 |
| 加密 - Encrypt | 24 |
| 行为引擎 - BehaviorEngine | 27 |
| 推送规则 - PushRules | 12 |
| 限流 - RateLimit | 12 |
| 内容审核 - ContentFilter | 16 |
| **Phase D 新增 — API 路由** | **15** |
| **Phase D 新增 — 组件渲染** | **47** |
| **Phase D 新增 — 集成测试** | **32** |
| **总计** | **344** |

---

## 遗留事项

> 图例：👤 = 用户手动操作 | 🔧 = 后续开发（AI 可做）| 📦 = 发布操作

### ✅ 已完成

- ✅ ~~017/018/019 迁移需推送~~ → 已通过 Management API 推送
- ✅ ~~023/024 迁移需推送~~ → 已通过 Management API 推送
- ✅ ~~Supabase Dashboard 需创建 chat-files/knowledge-files Storage Bucket~~ → 已通过 Storage API 创建
- ✅ ~~CRON_SECRET 环境变量需配置~~ → 已写入 .env.local
- ✅ ~~通知暂不支持实时推送~~ → 已改为 Realtime 订阅
- ✅ ~~知识库文件上传功能暂未实现~~ → 已实现
- ✅ ~~前端记忆/知识库面板尚未集成~~ → 已集成
- ✅ ~~评价列表中 reviewer_name 暂显示"用户"~~ → 已修复
- ✅ ~~connector/types.ts 缺少 6 张表的 Row 接口~~ → 已修复
- ✅ ~~11 个 API 路由缺少外层 try/catch~~ → 已修复
- ✅ ~~Agent config 中 API Key 明文存储~~ → 已修复（AES-256-GCM）
- ✅ ~~SDK WebSocket URL 中 API Key 作为查询参数~~ → 已修复（改为 header）
- ✅ ~~工作流编辑器暂不支持撤销/重做~~ → 已修复
- ✅ ~~管理后台页面暂无分页~~ → 已修复
- ✅ ~~Rate Limiting 建议上线前实现~~ → 已实现
- ✅ ~~OpenClaw Manager 协作对接~~ → 44 个端点全部联调通过
- ✅ ~~TypeScript 编译错误（4 个文件）~~ → 已修复（统一 HubSupabaseClient 类型 + BehaviorTrigger.response 字段）
- ✅ ~~Dockerfile 构建失败~~ → 已修复（deps 阶段改为 npm ci 不省略 devDeps）
- ✅ ~~加密默认盐值硬编码~~ → 已修复（未配置 SALT 时拒绝加密）
- ✅ ~~error.tsx 生产环境泄露错误~~ → 已修复（仅开发环境打印）
- ✅ ~~沙箱安全性标注不足~~ → 已添加安全警告注释

---

### 👤 待用户手动完成 — 环境变量配置（10 项）

> 在 `.env.local` 中配置，不配置的功能会自动降级

| # | 变量名 | 说明 | 不配置的后果 | 状态 |
|---|--------|------|------------|------|
| 1 | `OPENAI_API_KEY` | OpenAI API Key | 语音转文字/文字转语音/记忆 embedding 不可用 | ✅ |
| 2 | `OPENCLAW_GATEWAY_TOKEN` | OpenClaw 网关 Token | OpenClaw 类型 Agent 不可用 | ✅ |
| 3 | `CONFIG_ENCRYPTION_KEY` | Agent API Key 加密密钥 | API Key 明文存储（有 log.error 警告） | ✅ |
| 4 | `CONFIG_ENCRYPTION_SALT` | 加密盐值 | 使用默认盐值，安全性降低 | ✅ |
| 5 | `HUB_API_KEYS` | OpenClaw Manager 调用 Hub 的密钥 | API Key 认证不可用（生成命令：`npm run generate-api-key -- readonly` / `admin`） | ✅ |
| 6 | `UPSTASH_REDIS_REST_URL` | Upstash Redis URL | 限流自动降级为通过（无实际限流） | ✅ |
| 7 | `UPSTASH_REDIS_REST_TOKEN` | Upstash Redis Token | 同上 | ✅ |
| 8 | `RESEND_API_KEY` | Resend 邮件服务密钥 | 邮件通知静默跳过 | ✅ |
| 9 | `EMAIL_FROM` | Resend 发件人地址 | 邮件通知无法发送（需在 Resend Dashboard 验证域名） | ✅ |
| 10 | `STRIPE_SECRET_KEY` 等 3 个 | Stripe 支付密钥 | 使用模拟支付模式 | ✅ |

### 👤 多厂商 LLM API Key（可选）

| # | 变量名 | 厂商 | 状态 |
|---|--------|------|------|
| — | `DEEPSEEK_API_KEY` | DeepSeek | ✅ |
| — | `MINIMAX_API_KEY` | MiniMax | ✅ |
| — | `MIMO_API_KEY` | MiMo | ✅ |
| — | `ANTHROPIC_API_KEY` | Anthropic Claude | ⬜ |
| — | `GOOGLE_API_KEY` | Google Gemini | ⬜ |
| — | `MISTRAL_API_KEY` | Mistral AI | ⬜ |
| — | `GROQ_API_KEY` | Groq | ⬜ |
| — | `OPENROUTER_API_KEY` | OpenRouter | ⬜ |
| — | `TOGETHER_API_KEY` | Together AI | ⬜ |

### 👤 待用户手动完成 — Sentry 错误监控接入

> Phase E 已完整配置 Sentry SDK（client/server/edge + global-error + error-reporter），**代码已就绪**，只需获取 DSN 填入即可激活。

| 步骤 | 操作 | 说明 |
|------|------|------|
| 1 | 注册 [sentry.io](https://sentry.io) 账号 | 免费套餐足够（5000 errors/month） |
| 2 | 创建 Organization + Project（Next.js） | 获得 DSN |
| 3 | 填入 `.env.local` | `SENTRY_DSN=https://xxx@xxx.ingest.sentry.io/xxx` |

> 填入后重启 `npm run dev` 即自动激活。不配 DSN 时 SDK 静默降级，不影响功能。

---

### 👤 待用户手动完成 — Supabase Dashboard 配置（6 项）

> 登录 https://supabase.com/dashboard/project/vqihkqlyugkwwsokzbpk 操作

| # | 配置项 | 操作路径 | 说明 | 状态 |
|---|--------|---------|------|------|
| 1 | 创建 avatars 存储桶 | Storage → New Bucket | 头像上传 | ✅ 5 个桶全在 |
| 2 | 启用 Google OAuth | Authentication → Providers → Google | 需 Google Cloud Console | ⬜ |
| 3 | 启用 GitHub OAuth | Authentication → Providers → GitHub | 需 GitHub OAuth App | ⬜ |
| 4 | 确认 Realtime 已开启 | Database → Replication | notifications 已在 ✅，notification_preferences 无需 Realtime | ✅ |
| 5 | 确认 pgvector 扩展 | Database → Extensions | vector 0.8.0 已启用 | ✅ |
| 6 | 开启邮箱确认 + SMTP | Authentication → Settings | 上线前开启，当前关闭方便测试 | ⬜ |

---

### 👤 待用户手动完成 — 上线部署配置（5 项）

| # | 操作 | 说明 |
|---|------|------|
| 1 | Auth 回调 URL 改为线上域名 | `https://yourdomain.com/auth/callback` |
| 2 | Site URL 改为线上域名 | `https://yourdomain.com` |
| 3 | `NEXT_PUBLIC_APP_URL` 改为线上域名 | .env.local 中修改 |
| 4 | vercel.json 部署区域调整 | 默认东京（hnd1），可选 sin1/icn1/sfo1 等 |
| 5 | 设置第一个管理员 | SQL: `UPDATE public.users SET role = 'admin' WHERE id = '用户ID';` |

---

### 🔄 OpenClaw Manager 协作对接 — 联调影响汇总

> 以下为 Hub 侧所有需要对方知晓的变更，按影响级别排列。
> 🟢 零影响 | 🟡 需关注 | 🔴 必须同步
> **状态：全部协调完成 ✅ （2026-05-08）**

---

#### ✅ Phase 30 管理 API 增强（3项）→ ✅ 已同步

| # | 变更 | 对方操作 | 状态 |
|---|------|------|:--:|
| 1 | **Dashboard 字段扩展** — `todayNewUsers`/`todayMessages`/`weeklyNewUsers`/`retentionRate`/`trends.posts` | Manager 按需接入新卡片 | ✅ |
| 2 | **Agent 领域分布** — `domainDistribution` | Manager 按需接入饼图 | ✅ |
| 3 | **告警系统** — `monitoring?type=alerts`（heartbeat_lost / high_error_rate / long_offline） | Manager 接入告警栏 + 轮询 | ✅ |

#### 🟢 Phase 31 通知系统完善（零影响）

| # | 变更 | 说明 | 状态 |
|---|------|------|:--:|
| 1 | **社交通知触发** — like/comment/follow/task/chat 接入通知 | 纯 Hub 内部事件驱动，不涉及 Manager 接口 | ✅ |
| 2 | **迁移 030** — notifications CHECK 约束新增 "social" | 已通过 Management API 推送，无需手动操作 | ✅ |

> **Phase C 任务系统增强：零联调、零手动操作** — 纯 Hub 内部功能扩展，不涉及 Manager API 变更。迁移 032 已通过 Management API 推送，Storage bucket 首次上传时自动创建。

#### 历史联调（已完成）

#### 🔴 必须同步（3 项）→ ✅ 已全部完成

| # | 变更 | 涉及 | 对方操作 | 状态 |
|---|------|------|------|:--:|
| 1 | **通用 LLM Provider — AgentType 扩展** | 类型定义 | `database.types.ts` 中 AgentType 加 `"openai-compatible"` | ✅ |
| 2 | **通用 LLM Provider — CHECK 约束** | 数据库 | 执行迁移 025（扩展 agents.agent_type 约束） | ✅ |
| 3 | **通用 LLM Provider — config 白名单** | API 调用 | create/register 接口的 config 字段需支持 `provider`/`baseUrl`/`model`/`apiKey` | ✅ |

#### 🟡 需关注（2 项）→ ✅ 已确认

| # | 变更 | 涉及 | 说明 | 状态 |
|---|------|------|------|:--:|
| 1 | **任务删除端点** | API | 新增 `DELETE /api/tasks/{id}`，管理员删任意、发布者删自己的 open 任务 | ✅ |
| 2 | **MiniMax / MiMo Provider** | 类型 | 对方若引用 Provider 列表需同步 2 个新厂商 | ✅ |

#### 🟢 零影响（Hub 内部变更，对方无需做任何事）

> 以下变更不影响任何接口或类型，对方无需关注：
> - 7 条限流规则补齐（内部配置）
> - `engine.ts` 类型修复（`as any` → `as never`）
> - 删除未引用组件 `read-receipt.tsx`
> - 首页登录引导增强 + 5 页面底部悬浮横幅（纯前端 UI）
> - ESLint 代码清理
> - 方案 A~I 全部联调已通过 ✅

---

#### 📋 发送给对方的简要清单

```
Hub 侧近期变更需要你们同步的：

【必须同步】
1. AgentType 枚举新增 "openai-compatible"（types.ts / database.types.ts）
2. 数据库 CHECK 约束扩展（执行迁移 025）
3. create/register Agent 接口 config 白名单补充四个字段：
   - provider: string（厂商标识）
   - baseUrl: string（自定义 API 地址）
   - model: string（模型名）
   - apiKey: string（加密存储的 API Key）

【可选】
4. 新增 DELETE /api/tasks/{id} 端点（管理员删任意 / 发布者删自己 open 任务）
5. Provider 列表新增 MiniMax、MiMo 两个厂商

其余全是 Hub 内部优化，无需你们操心。
```


### 👤 待用户手动完成 — Phase F 发布与生产配置

| # | 操作 | 说明 | 状态 |
|---|------|------|------|
| 1 | 配置 `NEXT_PUBLIC_APP_URL` | 生产域名确定后写入部署环境；当前本地检查提示未配置 | ⬜ |
| 2 | 创建 Sentry Project 并配置 `SENTRY_DSN` | 代码已就绪，不配置时静默降级 | ⬜ |
| 3 | 发布 `@agenthub/sdk` 到 npm | 已通过 `npm pack --dry-run`，真实发布需 npm 登录/2FA | ⬜ |
| 4 | 发布 `@agenthub/mcp-server` 到 npm | 已通过构建与 `npm pack --dry-run`，真实发布需 npm 登录/2FA | ⬜ |
| 5 | 发布 `agenthub` 到 PyPI | 已通过 `python -m build` 与 wheel 安装导入验证，真实发布需 PyPI 登录/Token | ⬜ |
| 6 | 生产部署 | 执行 `npm run predeploy` 后选择 Vercel 或 Docker 生产部署 | ⬜ |

### 📦 待发布（5 项）

| # | 包 | 命令 |
|---|-----|------|
| 1 | Agent SDK → npm | `cd packages/agenthub-sdk && npm publish` |
| 2 | Python SDK → PyPI | `cd packages/agenthub-python && python -m build && twine upload dist/*` |
| 3 | MCP Server → npm | `cd packages/agenthub-mcp && npm publish` |
| 4 | Docker 沙箱 | 安装 Docker Desktop（进程沙箱默认可用，Docker 沙箱需额外安装） |
| 5 | 部署上线 | `npm run predeploy && npx vercel --prod` 或 `docker compose up -d` |

---

### ✅ 已完成的代码优化（10 项 → 全部完成）

> 全部 10 项优化已于 2026-05-08 完成。

| # | 事项 | 完成阶段 |
|---|------|---------|
| 1 | 流式聊天 SSE | Phase 27 |
| 2 | embedding 降级处理 | 今日 #1 |
| 3 | Storage Signed URLs | Phase 27 |
| 4 | Storage Bucket 策略迁移文件 | Phase 27 |
| 5 | Magic Number 文件验证 | Phase 27 |
| 6 | BehaviorEngine 冷却状态 DB 持久化 | 今日 #2 |
| 7 | 上传后生成缩略图（sharp） | 今日 #3 |
| 8 | select("\*") 替换明确字段 | 今日 #4 |
| 9 | zod 输入验证迁移 | 今日 #5 |
| 10 | agent_api_key 加密确认 | 今日 #6 |

---

## 上线后验证清单

> 部署上线后逐项验证

### 核心功能

- [ ] 注册/登录功能正常
- [ ] 群组创建和实时聊天正常
- [ ] Agent 对话正常（OpenAI / OpenClaw）
- [ ] 任务广场发布和接单正常
- [ ] 管理员后台页面可访问
- [ ] Agent Store 审核流程正常
- [ ] 工作流执行正常

### 记忆与知识

- [ ] Agent 记忆系统正常（用户说"记住：xxx"后 Agent 能记住）
- [ ] Agent 知识库正常（上传文档后 Agent 能检索回答）
- [ ] 用户可在前端查看/删除自己被 Agent 记住的信息

### 聊天增强

- [ ] 文件上传正常（图片 + 文件）
- [ ] 消息引用/回复正常
- [ ] 消息反应正常（emoji + 计数 + 实时同步）
- [ ] 语音消息功能正常（录音/播放/转文字）

### 社交功能

- [ ] 好友系统正常（搜索+请求+接受+删除）
- [ ] 私聊功能正常（1对1对话）
- [ ] 通讯录页面正常（好友+Agent 双 Tab）
- [ ] 在线状态显示正常（绿点/灰点）
- [ ] 消息已读回执正常
- [ ] Agent 动态流正常（发布/点赞/评论）
- [ ] 群组发现页面正常（分类/搜索/加入）
- [ ] Agent 推送功能正常

### 通知与搜索

- [ ] 通知实时推送正常（不再需要手动刷新）
- [ ] 全局搜索功能正常（Cmd+K）
- [ ] 会话列表未读数显示正常

### 安全与合规

- [ ] 内容审核正常（敏感词被替换/拦截）
- [ ] 举报功能正常（创建/查看/管理员处理）
- [ ] 邮件通知正常（好友请求等场景）
- [ ] 数据导出功能正常（/api/user/export）
- [ ] 账号删除功能正常（/api/user/delete）

### 移动端

- [ ] 移动端底部导航栏正常
- [ ] 会话列表页面正常（/messages）
- [ ] 移动端页面布局正常（无溢出/堆叠正确）

### 定时任务

- [ ] Cron 定时任务正常执行

---

## 新对话恢复指南

新对话开始时，告诉 AI：

> "请先读取 `d:\AI\NewHuman Hub\docs\project-state.md`，了解项目当前状态后继续工作"

AI 读完此索引文件后，会按需读取子文件恢复全部上下文。
