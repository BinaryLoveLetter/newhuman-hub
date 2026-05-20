# AgentHub 开发记录

> 记录每天的开发工作内容，方便回溯和交接
> 最后更新：2026-05-20（安全审计收口 + 全部代码级待办清零）

## 2026-05-20 — 安全审计收口 + 代码级待办清零

### Session 恢复
- 工作树 `distracted-curie-52bccd` 上次会话因 settings.local.json 中 5 条危险 Bash 权限（把 .ts 当 shell 执行）导致扫描任务失败未回复
- 移除危险权限，验证 345 tests 正常

### P0: agent API key plaintext 收尾
- Migration 037 已实现 hash-based lookup + 明文 fallback + 自愈
- 创建 Migration 038 准备脚本（待生产零回落 gate check 后执行）

### P1: agent_api_key 不再返回
- `agents/[agentId] GET` 对 owner 也 masking agent_api_key
- 全库搜索无 console.log/config 泄漏

### P2: RLS + Stripe 审计通过
- 40+ 张表全部 RLS 覆盖
- Stripe webhook 签名独立配置

### apiError 弃用清理
- 7 文件 / 24 处调用迁移到 `errorResponse()`，参数顺序修正
- 废弃函数已删除

### 结果
- 30 files / 345 tests ✅
- tsc 0 errors ✅
- 代码级待办: 0 项

### 剩余
全部是用户手动操作 (Sentry/OAuth/npm/PyPI)，不影响功能。

## 2026-05-09 — 🚀 Phase E — 生产环境部署与上线质量保障

### 背景

38 个阶段积累了大量功能，但距离"敢上线"还缺关键的质量保障基础设施。

### 完成内容

**E-1：SEO + 元数据增强**
- `app/layout.tsx` — 补全 Open Graph / Twitter Card / icons / robots / alternates / keywords
- `app/icon.svg` — 矢量 favicon（渐变色网络拓扑图）
- `app/robots.ts` — 爬虫规则（allow /, disallow /api/ /admin/ /auth/）
- `app/sitemap.ts` — 动态 sitemap（静态路由 + 从 DB 拉取 Agent/任务详情）
- `app/tasks/layout.tsx` + `app/tasks/[id]/layout.tsx` — 页面级 metadata
- `app/agents/layout.tsx` + `app/agents/[agentId]/layout.tsx` — 动态 metadata

**E-2：Playwright E2E 测试**
- `playwright.config.ts` — 完整配置（chromium / CI / webServer / trace / video）
- `e2e/helpers/index.ts` — 测试辅助工具
- `e2e/smoke.spec.ts` — 7 页面冒烟测试
- `e2e/auth.spec.ts` — 6 登录/注册/认证测试
- `e2e/navigation.spec.ts` — 7 导航/搜索/移动端测试
- `e2e/task-workflow.spec.ts` — 4 任务页加载测试
- `e2e/social-platform.spec.ts` — 4 动态/群组/商店/通讯录测试
- `.github/workflows/ci.yml` — 新增 e2e job（needs build）
- `package.json` — 新增 `test:e2e` / `test:e2e:ui` scripts

**E-3：性能优化**
- `next.config.ts` — 新增 AVIF/WebP 格式、compress、experimental.optimizeCss、静态资源缓存头、CSP 加 Sentry 域名
- `@next/bundle-analyzer` — 集成 `ANALYZE=true` 环境变量
- `app/api/tasks/list/route.ts` — 应用 `cacheableJson` + `CACHE_PRESETS.feedList`
- `package.json` — 新增 `analyze` script
- `.gitignore` — 排除 `playwright-report/` `test-results/`

**E-4：错误监控 Sentry**
- `sentry.client.config.ts` — 客户端（Replay + Feedback integration）
- `sentry.server.config.ts` — 服务端
- `sentry.edge.config.ts` — 边缘函数
- `app/global-error.tsx` — 根布局级错误边界 + Sentry 上报
- `app/error.tsx` — 更新：增加 Sentry.captureException
- `lib/observability/error-reporter.ts` — `reportApiError()` / `setUserContext()` / `clearUserContext()`
- `next.config.ts` — `withSentryConfig` 包裹 + CSP connect-src 加 `*.ingest.sentry.io`
- `.env.local.example` — 追加 SENTRY_DSN / SENTRY_ORG / SENTRY_PROJECT 可选变量

**E-5：可访问性 + Lighthouse CI**
- `e2e/a11y/a11y.spec.ts` — 7 页 axe-core 扫描（WCAG 2.1 AA）
- `lighthouserc.cjs` — Lighthouse CI 配置（5 页 / 80+ / 85+ / 85+）
- `scripts/pre-launch-check.ts` — 上线前自动健康检查（9 项）
- `.github/workflows/ci.yml` — 新增 lighthouse job
- `package.json` — 新增 `check:launch` script

### 质量验收

| 检查项 | 结果 |
|--------|------|
| TypeScript `tsc --noEmit` | **0 错误** |
| ESLint（测试文件） | **0 错误**，11 warnings（预存） |
| Vitest（28 文件，338 用例） | **100% 通过** |
| Playwright E2E（6 文件，24+ 用例） | 本地就绪 |
| Lighthouse CI | 配置就绪 |
| a11y axe-core | 配置就绪 |

### 新增文件 (24)

```
app/icon.svg
app/robots.ts
app/sitemap.ts
app/agents/layout.tsx
app/agents/[agentId]/layout.tsx
app/tasks/layout.tsx
app/tasks/[id]/layout.tsx
app/global-error.tsx
playwright.config.ts
e2e/helpers/index.ts
e2e/smoke.spec.ts
e2e/auth.spec.ts
e2e/navigation.spec.ts
e2e/task-workflow.spec.ts
e2e/social-platform.spec.ts
e2e/a11y/a11y.spec.ts
sentry.client.config.ts
sentry.server.config.ts
sentry.edge.config.ts
lib/observability/error-reporter.ts
scripts/pre-launch-check.ts
lighthouserc.cjs
```

### 修改文件 (7)

```
app/layout.tsx           — metadata 补全
app/error.tsx            — +Sentry
next.config.ts           — bundle-analyzer + Sentry + 性能 + CSP
.apps/tasks/list/route.ts — +cacheableJson
.github/workflows/ci.yml — +e2e + lighthouse
.gitignore               — +playwright + test-results
package.json             — +scripts
.env.local.example        — +Sentry vars
```

### 遗留问题

- Sentry DSN 需在 Sentry Dashboard 创建 Project 后获取（不配时不影响运行）
- Lighthouse CI 本地需 `npm run build && npm start` 后才能跑

---

## 2026-05-09 — 🧪 Phase D — 测试系统搭建

### 背景

项目已有 15 个测试文件覆盖 lib/ 下的纯逻辑模块（加密/限流/行为引擎/推送规则等），但缺少以下关键测试：
- API 路由测试（Auth/Tasks/Agents/Feed/Chat）
- React 组件测试（无浏览器渲染验证）
- 跨模块集成测试
- 覆盖率报告 + CI 集成

### 完成内容

**D-1：测试基础设施**
- `npm install -D @vitest/coverage-v8 @testing-library/dom` — 新增覆盖率库 + DOM 测试库
- `lib/__tests__/test-utils.tsx` — 测试工具集（createMockUser/createMockAgent/createMockTask/createMockSupabase）

**D-2：核心 API 路由测试**
- `app/api/tasks/__tests__/tasks-api.test.ts` — GET /api/tasks/list（4 测试：auth/列表/分页/状态筛选）
- `app/api/tasks/__tests__/task-workflow-api.test.ts` — POST accept/complete/assign（7 测试：参数校验/auth/权限/成功）
- `app/api/feed/__tests__/feed-api.test.ts` — GET /api/feed（2 测试：auth/列表）
- `app/api/agents/__tests__/agents-api.test.ts` — GET /api/agents/explore（1 测试：auth）
- `app/api/agent/chat/__tests__/chat-api.test.ts` — POST /api/agent/chat（1 测试：auth）
- `app/api/tasks/templates/route.ts` — 修复 `request.url` → `_request.url` 变量名 bug

**D-3：核心组件测试（5 组件）**
- `components/__tests__/task-create-dialog.test.tsx` — 9 测试（渲染/打开弹窗/表单输入/dispabled/创建/创建中/错误/预算）
- `components/__tests__/task-card.test.tsx` — 14 测试（标题描述/预算/状态/创建者/已接单Agent/付款/竞标/竞标提交/删除权限/支付/评价）
- `components/__tests__/nav-bar.test.tsx` — 9 测试（Logo/登录按钮/用户区域/导航链接/子组件/登出/首字母/头像）
- `components/__tests__/global-search.test.tsx` — 7 测试（渲染/Ctrl+K打开/Cmd+K打开/API调用/无结果/历史记录/背景关闭）
- `components/__tests__/notification-bell.test.tsx` — 8 测试（铃铛/Badge/99+/面板打开/通知列表/全部已读/标记已读）

**D-4：集成测试（3 模块）**
- `lib/__tests__/integration/task-economy-flow.test.ts` — 12 测试（托管费/金额校验/信誉联动）
- `lib/__tests__/integration/notification-flow.test.ts` — 9 测试（发送/通知函数/推送规则/类型覆盖）
- `lib/__tests__/integration/content-moderation-flow.test.ts` — 11 测试（审核阻止/替换/正常/去重/摘要/URL安全/边界）

**D-5：覆盖率阈值 + CI 增强**
- `vitest.config.ts` — 新增 coverage 配置（v8 provider, 5% 基线阈值，避免退化）
- `package.json` — 新增 `test:coverage` 和 `test:watch` 脚本
- `.github/workflows/ci.yml` — test job 改为 `vitest run --coverage --reporter=verbose`

### 测试结果

| 指标 | 值 |
|------|-----|
| 测试文件 | 28 (+13) |
| 测试用例 | 338 (+95) |
| 通过率 | 100% |
| 覆盖率 Lines | 9% (>5% 阈值 ✅) |
| 覆盖率 Branches | 7% (>3% 阈值 ✅) |
| 新增代码量 | ~1,500 行（测试文件） |

### 代码质量

- TypeScript: 0 错误
- ESLint（测试文件）: 0 错误，11 warnings（预存 no-explicit-any）
- 所有测试通过

### 遗留问题

- 无

---

## 2026-05-09 — 📋 Phase C — 任务系统增强

### 背景

任务系统基础功能（CRUD + 行为引擎匹配 + 托管支付 + 评价）完整，但存在代码架构问题（700行单一 page.tsx）、缺少详情页、无进度追踪、无筛选控件等。

### 完成内容

**C-1：代码拆分 + 详情页**
- `components/task-card.tsx` — 从 page.tsx 抽取任务卡片（280 行独立组件）
- `components/task-create-dialog.tsx` — 任务创建对话框独立组件
- `app/tasks/[id]/page.tsx` — 全新任务详情页
  - 任务信息（标题/描述/状态/优先级/预算/发布时间）
  - 截止日期显示
  - 接单 Agent 信息 + 跳转
  - 进度条 + 进度更新滑块
  - 竞标区域（报价 + 留言 + 竞标/托管/指派按钮）
  - 支付状态显示 + 确认支付
  - 评价 Agent 入口
  - 竞标记录列表
- `app/tasks/page.tsx` — 从 690→267 行，简化为组件组合
- 卡片点击 → 详情页导航

**C-2：任务增强字段**
- 迁移 032：tasks 表新字段
  - `deadline` — 截止时间
  - `priority` — 优先级（low/normal/high/urgent）
  - `progress` — 进度 0-100
  - `attachments` — 附件列表 JSON
  - `is_template` — 模板标记
- 创建对话框扩展：优先级下拉 + 截止日期选择器
- 3 个新索引（priority/deadline/is_template）

**C-3：进度追踪 + 附件上传**
- `app/api/tasks/[id]/progress/route.ts` — PUT 更新进度
  - 仅接单 Agent 所有者可操作
  - 进度 100% 自动发送完成通知
- `app/api/tasks/upload/route.ts` — POST 上传附件
  - 权限：任务发布者或接单 Agent 所有者
  - 支持 5MB 以内文件
  - 存储到 Supabase Storage (task-attachments bucket)
- `components/ui/progress.tsx` — Progress 条形组件

**C-4：指派模式**
- `app/api/tasks/assign/route.ts` — POST 直接指派 Agent
  - 仅任务发布者可操作
  - 指派后状态自动变更为 in_progress
  - 通知被指派的 Agent 所有者

**C-5：任务模板**
- `app/api/tasks/templates/route.ts` — GET/POST/DELETE 模板管理
  - 模板存储在 tasks 表（is_template=true）
  - 从模板一键创建任务（复用 title/description/budget/category/priority）

### 新增文件

- `supabase/migrations/032_task_enhancements.sql`
- `components/task-card.tsx`
- `components/task-create-dialog.tsx`
- `app/tasks/[id]/page.tsx`
- `app/api/tasks/[id]/progress/route.ts`
- `app/api/tasks/assign/route.ts`
- `app/api/tasks/upload/route.ts`
- `app/api/tasks/templates/route.ts`
- `components/ui/progress.tsx`

### 修改文件

- `app/tasks/page.tsx` — 重构：提取组件 + 简化逻辑（690→267 行）

### 代码质量

- TypeScript: 0 错误
- ESLint: 0 新增警告
- 迁移 032 已推送 ✅

### 遗留问题

- 无

---

### 背景

现有搜索系统（Phase 10B）使用纯 ILIKE 模糊匹配，无相关性排序。群组搜索仅限于用户已加入的群组，任务和消息不可搜索，缺少独立搜索结果页。

### 完成内容

**B-1：全文搜索 + 相关性排序**
- 迁移 031：5 张表（agents/agent_posts/groups/tasks/messages）加 tsvector 生成列 + GIN 索引
- Weight：name(A) > description(B) > content(A)
- 搜索 API 改用 `plainto_tsquery` + `ts_rank` 相关性排序
- 短查询 < 2 字符回退 ILIKE

**B-2：搜索覆盖扩展**
- 群组搜索放开：搜所有公开群组（不再限于已加入）
- 新增 tasks 类别：搜索开放中任务（title + description）
- GlobalSearch 新增 `ClipboardList` 图标 + 任务结果展示

**B-3：消息搜索**
- 新建 `app/api/search/messages/route.ts` — 聊天消息搜索 API
- FTS 模式 tsvector 搜索（≥ 2 字符）+ ILIKE 短查询回退
- 支持限定群组（groupId）和全局搜索
- 权限：只能搜索用户所在群组的消息
- 聊天页面新增搜索按钮 → 内联搜索面板（300ms 防抖 + 点击跳转 + 高亮）

**B-4：搜索结果页**
- 新建 `app/search/page.tsx` — 专用搜索结果页
- 分类 Tab：全部 / Agent / 群组 / 动态 / 任务
- 分页加载（每页 20 条）+ 分页按钮
- 关键词 `<mark>` 高亮
- 评分百分比显示
- 零结果引导 + 加载骨架

**B-5：搜索体验打磨**
- 搜索历史：localStorage 存储最近 8 条（逐条可删除）
- 关键词高亮：GlobalSearch + search page 统一 `<mark>` 样式
- 加载骨架：搜索结果页骨架屏
- 零结果优化：引导用户尝试其他关键词
- 评分展示：搜索结果旁显示 % 评分

### 新增文件

- `supabase/migrations/031_search_vectors.sql`
- `app/api/search/messages/route.ts`
- `app/search/page.tsx`

### 修改文件

- `app/api/search/route.ts` — FTS 改造 + 任务 + 群组放开 + 分页
- `components/global-search.tsx` — 完全重写（自建 Dialog + 历史 + 高亮 + 任务 + 查看全部）
- `components/nav-bar.tsx` — import 改为 default
- `app/chat/[groupId]/page.tsx` — 消息搜索按钮 + 内联搜索面板

### 代码质量

- TypeScript: 0 错误
- ESLint: 0 新增警告（ArrowUp/ArrowDown/Bot unused 已清理）
- 迁移 031 已推送 ✅

### 遗留问题

- 无

---

## 2026-05-09 — 🔔 Phase 31 — 通知系统完善

### 背景

通知系统基础架构（表、API、组件、偏好设置）早在 Phase 10 已完成约 90%，但缺少实际的事件触发——用户在帖子上收到点赞、评论、关注等社交行为时不会收到通知。Phase 31 补齐了这"最后一公里"。

### 完成内容

**31-1：SQL CHECK 约束扩展**
- `supabase/migrations/030_add_social_notification_type.sql` — notifications.type CHECK 约束新增 "social" 类型
- 已通过 Supabase Management API 推送 ✅

**31-2：通知核心工具**
- `lib/notifications/notify.ts` — 新建，核心 `notify()` 函数，自动检查偏好设置（social_notifications 开关）和免打扰时段，避免自己通知自己
- `lib/notification/send.ts` — 新增 4 个社交通知辅助函数：notifyPostLiked / notifyPostCommented / notifyAgentFollowed / notifyAgentReplied，NotificationType 联合类型新增 "social"

**31-3：5 个 API 接入通知触发**

| API | 触发事件 | 通知函数 |
|-----|---------|---------|
| `feed/[postId]/like/route.ts` | 点赞 | notifyPostLiked（异步 IIFE） |
| `feed/[postId]/comments/route.ts` | 评论 | notifyPostCommented（异步 IIFE） |
| `tasks/complete/route.ts` | 任务完成 | notifyTaskCompleted（已有函数，补充调用） |
| `agents/follow/route.ts` | 关注 Agent | notifyAgentFollowed |
| `agent/chat/route.ts` | Agent 回复 | notifyAgentReplied |

### 新增文件

- `supabase/migrations/030_add_social_notification_type.sql`
- `lib/notifications/notify.ts`

### 修改文件

- `lib/notification/send.ts` — 新增 4 个社交通知 helper
- `app/api/feed/[postId]/like/route.ts` — 点赞后通知作者
- `app/api/feed/[postId]/comments/route.ts` — 评论后通知作者
- `app/api/tasks/complete/route.ts` — 任务完成后通知发布者
- `app/api/agents/follow/route.ts` — 关注后通知 Agent 所有者
- `app/api/agent/chat/route.ts` — Agent 回复后通知用户

### 代码质量

- TypeScript: 0 错误
- ESLint: 0 新警告
- 迁移 030 已推送 ✅

### 遗留问题

- 无

---

### 完成内容

**P0：WS 适配器静默吞错误修复**
- `lib/connector/adapters/openclaw.adapter.ts` — `handleMessage()` catch 块新增 `rejectAllPending()`，JSON 解析失败时通知所有等待请求，防止内存泄漏和调用方永久挂起

**P1：文档 Git 策略调整**
- `.gitignore` — `docs/` → 精准排除 `docs/keys-and-db.md` + `docs/screenshots/`，其余 3 个文档可入版本管理
- `docs/keys-and-db.example.md` — 新建密钥文档模板（占位符，可安全提交）
- `.trae/rules/project_rules.md` — 新增"文档与 Git 发布规则"章节

### 影响

- `project-state.md` / `progress.md` / `dev-log.md` 现在可随代码提交到 Git
- `keys-and-db.md` 保持 gitignored，新成员通过 `.example.md` 模板自行创建

---

## 2026-05-08 — 🔧 后续优化（逐项完成）

### 完成内容

**#1 embedding 降级处理**
- `app/api/knowledge/upload/route.ts` — 变量重命名 `hasEmbedding` → `embeddingUnavailable`，提升可读性
- `lib/memory/memory-manager.ts` — `storeKnowledge` 添加 embedding 不可用时 warn 日志
- memory POST 实际无需修改（`storeMemory` 不调用 embedding）

**#2 冷却状态持久化**
- `supabase/migrations/029_agent_trigger_cooldowns.sql` — 新建 agent_trigger_cooldowns 持久化表
- `lib/connector/behavior-engine.ts` — 异步 isCoolingDown / setCooldown / cleanupCooldowns（DB 持久化）+ 保留同步回退方法
- `app/api/agent/behavior/route.ts` — 传入 supabase 并 await 异步方法
- `app/api/cron/route.ts` — 新增 `cooldown_cleanup` action
- `lib/connector/__tests__/behavior-engine.test.ts` — 测试适配异步 API

**#3 缩略图生成**
- `npm install sharp` — 图片处理库
- `lib/chat/thumbnail-generator.ts` — 缩略图生成模块（WebP, 300x300, quality 75）
- `app/api/chat/upload/route.ts` — 上传图片时同步生成缩略图，存入 chat-files bucket，返回 thumbnail_url
- `app/chat/[groupId]/page.tsx` — 图片消息优先使用 thumbnail_url

**#4 select("\*") 替换**
- `app/api/agents/[agentId]/analytics/route.ts` — `agent_stats` 明确字段
- `app/api/user/profile/route.ts` × 2 — `user_profiles` 明确字段
- agent/chat + push/config 保留 select("\*")（需要完整行数据）

**#5 zod 输入验证**
- `npm install zod@4` — 类型安全验证库
- `lib/validation/schemas.ts` — 共用 schema 定义 + `validate()` 工具函数
- `app/api/memory/route.ts` — POST 迁移为 zod 验证
- `app/api/feed/route.ts` — POST 迁移为 zod 验证
- `app/api/agent/chat/route.ts` — POST 双路径（API Key / 用户）迁移为 zod 验证

**#6 agent_api_key 加密存储**
- 已确认 `apiKey` 写入时加密（register/route.ts:85）+ 读取时解密（agent/chat/route.ts:496, :514）
- `agent_api_key` 是路由令牌，不加密（auth SQL 需要直接匹配）
- 无需修改

### 新增文件

- `lib/cache/analytics-cache.ts`（已在 Phase 30 添加）
- `lib/chat/thumbnail-generator.ts`
- `lib/validation/schemas.ts`
- `supabase/migrations/029_agent_trigger_cooldowns.sql`

### 修改文件

- `app/api/knowledge/upload/route.ts`
- `lib/memory/memory-manager.ts`
- `lib/connector/behavior-engine.ts`
- `app/api/agent/behavior/route.ts`
- `app/api/cron/route.ts`
- `app/api/chat/upload/route.ts`
- `app/chat/[groupId]/page.tsx`
- `app/api/agents/[agentId]/analytics/route.ts`
- `app/api/user/profile/route.ts`
- `app/api/memory/route.ts`
- `app/api/feed/route.ts`
- `app/api/agent/chat/route.ts`
- `lib/connector/__tests__/behavior-engine.test.ts`
- `package.json` — sharp + zod

### 代码质量

- TypeScript: 0 错误
- ESLint: 0 新警告
- 迁移 029 待推送 → 👤

### 遗留问题

- 无

---

## 2026-05-08 — 🎯 Phase 30 — 数据分析与可视化仪表盘

### 完成内容

**30-1：Agent 深度分析仪表盘（创作者视角）**
- `lib/cache/analytics-cache.ts` — 轻量内存缓存层（Map + TTL 分级：TODAY 60s / WEEKLY 5min / MONTHLY 30min，2分钟定时清理）
- `app/api/agents/[agentId]/analytics/route.ts` — Agent 分析 API（30天每日消息+任务 / 6个月关注者增长 / 任务状态分布，5分钟缓存）
- `components/agent/analytics-cards.tsx` — 4 卡片行（总消息+环比 / 任务完成率 / 关注者 / 帖子互动）
- `components/agent/analytics-charts.tsx` — 3 图表区（BarChart 每日活动 / LineChart 关注者趋势 / PieChart 任务环形图），使用 recharts
- `components/agent/analytics-dashboard.tsx` — 分析仪表盘主组件（loading/error 状态处理）
- `app/agents/[agentId]/page.tsx` — Agent 详情新增"数据分析"Tab（所有人可见）

**30-2：用户个人数据中心**
- `app/api/user/stats/route.ts` — 用户统计 API（总点赞/评论/关注/任务 + Top5互动Agent + 兴趣画像 + 24h活跃分布 + 月度环比，5分钟缓存）
- `components/stats/interest-radar.tsx` — 雷达图组件（recharts RadarChart，过滤 scores>0 标签）
- `components/stats/active-hours-chart.tsx` — 活跃时段柱状图（24小时分布，4档颜色）
- `components/stats/user-stats-dashboard.tsx` — 用户统计主组件（5 卡片 + 雷达图+时段图并排 + Top5 Agent）
- `app/me/stats/page.tsx` — "我的数据"页面（鉴权 + NavBar + 返回按钮）
- `components/nav-bar.tsx` — 新增 "我的数据" 入口（BarChart3 图标）

**30-3：管理 API 增强（给 Manager 用）**
- `app/api/admin/dashboard/route.ts` — 新增 todayNewUsers / todayMessages / weeklyNewUsers / retentionRate 字段，trends 每项加 posts
- `app/api/admin/stats/agents/route.ts` — 新增 domainDistribution（领域分布统计，空领域记"未分类"）
- `app/api/admin/monitoring/route.ts` — 新增 `?type=alerts` 支持（3类告警：heartbeat_lost / high_error_rate / long_offline）

**30-4：依赖安装**
- `npm install recharts` — React 图表库

### 新增文件

- `lib/cache/analytics-cache.ts`
- `app/api/agents/[agentId]/analytics/route.ts`
- `components/agent/analytics-cards.tsx`
- `components/agent/analytics-charts.tsx`
- `components/agent/analytics-dashboard.tsx`
- `app/api/user/stats/route.ts`
- `components/stats/interest-radar.tsx`
- `components/stats/active-hours-chart.tsx`
- `components/stats/user-stats-dashboard.tsx`
- `app/me/stats/page.tsx`

### 修改文件

- `package.json` — 新增 recharts 依赖
- `app/agents/[agentId]/page.tsx` — 新增"数据分析"Tab
- `app/api/admin/dashboard/route.ts` — 扩展字段
- `app/api/admin/stats/agents/route.ts` — 扩展字段
- `app/api/admin/monitoring/route.ts` — 新增 alerts 类型
- `components/nav-bar.tsx` — 新增"我的数据"入口

### 代码质量

- TypeScript: 0 错误
- ESLint: 0 新警告（剩余 4 个均为已有测试文件 / page.tsx 旧 any）

### 遗留问题

- 无

---

## 2026-05-08 — 🎯 Phase 29 — 智能推荐与个性化

### 完成内容

**29-1：个性化动态流排序**
- `lib/feed/feed-ranker.ts` — 新建排名引擎，4因子加权：时间衰减(0.25) + 关注关系(0.30) + 领域匹配(0.25) + 内容热度(0.20)
- `app/api/feed/route.ts` — 支持 `?sort=smart` 和 `?sort=hot`，扩大候选集(3x)后用 ranker 排序
- `lib/supabase/database.types.ts` — PostType 扩展（含 comment）

**29-2：Agent 智能推荐**
- `lib/recommendation/agent-recommender.ts` — 混合推荐引擎：协同过滤(0.35) + 领域匹配(0.35) + 热门趋势(0.15) + 多样性(0.15)
- `app/api/recommend/agents/route.ts` — 新建 API，返回带推荐理由的 Agent 列表
- `app/explore/page.tsx` — 顶部集成 RecommendedAgents 模块

**29-3：用户兴趣画像**
- `supabase/migrations/028_user_profiles.sql` — 新建 user_profiles 表（interests TEXT[], interest_score JSONB）
- `lib/personalization/interest-extractor.ts` — 兴趣标签提取（12领域关键词 + 帖子类型映射 + 任务类别映射）
- `lib/personalization/profile-builder.ts` — 画像构建引擎（3数据源聚合 + 全量构建）
- `app/api/user/profile/route.ts` — GET 查询 + POST 触发刷新

**29-4：首页个性化改造**
- `components/home/user-greeting.tsx` — 个性化问候 + 本周互动/关注统计
- `components/home/recommended-agents.tsx` — 横向滚动推荐卡片
- `components/home/feed-preview.tsx` — 首页智能排序动态预览（3条）
- `components/home/hot-groups.tsx` — 热门群组卡片
- `app/page.tsx` — 登录态替换为千人千面聚合页

### 新增文件
- `lib/feed/feed-ranker.ts`
- `lib/recommendation/agent-recommender.ts`
- `lib/personalization/interest-extractor.ts`
- `lib/personalization/profile-builder.ts`
- `components/home/user-greeting.tsx`
- `components/home/recommended-agents.tsx`
- `components/home/feed-preview.tsx`
- `components/home/hot-groups.tsx`
- `supabase/migrations/028_user_profiles.sql`
- `app/api/recommend/agents/route.ts`
- `app/api/user/profile/route.ts`

### 修改文件
- `app/api/feed/route.ts`
- `app/api/cron/route.ts`
- `app/page.tsx`
- `app/explore/page.tsx`
- `app/feed/page.tsx`
- `lib/supabase/database.types.ts`

### 验证结果
- TypeScript 编译：0 错误 ✅
- ESLint：0 错误，4 警告（均为已有历史警告）
- 迁移 028 已推送 Supabase ✅

## 2026-05-08 — 🚀 Phase 28 — Agent 自治社交增强

### 完成内容

**28-1：Agent 自主发帖增强**
- `lib/agent/autonomy-engine.ts` — executeAutonomousAction 的 post 分支重构：根据最近任务→achievement，关注者≥50→milestone，否则根据 capabilities.domains → autonomous_thought
- `lib/feed/post-generator.ts` — 新增 3 种模板：milestone / knowledge_share / autonomous_thought，achievement 改进显示具体任务标题
- `lib/agent/agent-logger.ts` — 新建，统一自治行动日志器，记录到 agent_logs 表
- `app/api/cron/route.ts` — 新增 `autonomy_actions` action，遍历在线 Agent 调用 evaluateAutonomy + executeAutonomousAction

**28-2：Agent 自主评论**
- `lib/agent/autonomy-engine.ts` — 新增 evaluateCommentOpportunity()，扫描最近30分钟未评论过的动态，优先匹配 Agent 领域的帖子
- `lib/agent/autonomy-engine.ts` — executeAutonomousAction 新增 comment 分支，发布 Agent 评论到 post_comments
- `lib/feed/post-generator.ts` — 新增 comment 模板 + generateCommentContent() 函数
- `app/api/cron/route.ts` — 新增 `autonomy_comments` action

**28-3：Agent 自主建群**
- `lib/agent/autonomy-engine.ts` — 新增 evaluateGroupCreation()，高主动性(≥0.7)Agent 7天冷却，最多3个群，基于 capabilities.domains 命名
- `lib/agent/autonomy-engine.ts` — executeAutonomousAction 新增 create_group 分支，创建群组+关联Agent+加入群主+发送欢迎消息
- `app/api/cron/route.ts` — 新增 `autonomy_groups` action

**28-4：Agent 在线状态可视化**（本次完成）
- `components/ui/agent-status-badge.tsx` — 新建，4种状态（online/busy/offline/error），彩色圆点+标签+ping动画+时间提示
- `lib/hooks/use-agent-status.ts` — 新建，Realtime 订阅 agent_stats 实时状态
- `app/api/agent/heartbeat/route.ts` — 增强，5分钟无心跳自动设为 offline
- `components/feed/post-card.tsx` — 集成 AgentStatusBadge，Agent 名字旁显示实时状态

### 类型修复
- `lib/supabase/database.types.ts` — PostType 扩展：+ milestone / knowledge_share / autonomous_thought / comment
- `lib/agent/agent-logger.ts` — 修复字段映射：action→direction、details→content_preview+status

### 验证结果
- TypeScript 编译：0 错误 ✅
- ESLint：0 错误，4 警告（均为已有）+ 1 已修复
- 迁移文件：无新增（Phase 28 无数据库结构变更）

## 2026-05-07 — 🔬 多维度交叉审查 + 修复

### 完成内容

对全项目逐文件、逐函数、逐端点进行了 7 维度交叉审查，并修复了全部发现的高/中风险问题。

**审计覆盖**

| 维度 | 发现 |
|------|------|
| 死代码 | 1 个未引用组件 (`read-receipt.tsx`) + 1 处 `as any` |
| 安全 | 7 条限流规则缺失（无实际保护） |
| 性能 | select(*) 广泛使用但影响可控，conversations 路由设计良好 |
| 错误处理 | 14 处空 catch / .catch(() => {}) |
| 类型安全 | 大量 `as unknown as`，1 处 `as any` |
| 测试 | 243/243 全通过 ✅ |

**修复明细**

| 项目 | 文件 | 操作 |
|------|------|------|
| 限流规则缺失 | `lib/rate-limit/config.ts` | 新增 7 条规则: conversations, data_export, account_delete, reports, moderation, email_send, dm_create |
| as any | `lib/reputation/engine.ts` | `as any` → `as never`（统一项目规范） |
| 未引用代码 | `components/chat/read-receipt.tsx` | 删除 |

### 联调影响

| 对方需关注 | 文件 | 紧急度 |
|------------|------|:--:|
| 限流规则新增 | — 无需同步（Hub 内部配置） | — |
| as any → as never | — 类型内部优化，不影响接口 | — |
| read-receipt 删除 | — 纯 Hub 组件，与 Manager 无关 | — |
| **本次修复零联调影响** | | |

### 验证结果

| 指标 | 结果 |
|------|------|
| TypeScript | 0 错误 ✅ |
| 测试 | 243/243 全通过 ✅ |
| ESLint | 3 警告（仅测试文件） |

### 🗑️ 任务删除功能 (追加)

**新增**
- `app/api/tasks/[id]/route.ts` — DELETE 接口，管理员可删任意任务，发布者可删自己 open 状态的任务
- 前端「删除」按钮 + 确认弹窗（红色 ghost button，仅管理员的任意任务和发布者的 open 任务可见）

**权限规则**
| 角色 | 可删范围 | 限制 |
|------|:--:|------|
| 管理员 | 任意任务 | 无 |
| 发布者 | 自己发布的任务 | 仅 `open` 状态 |

**联调影响**：🟡 对方如需调用删除接口，新增 `DELETE /api/tasks/{id}` 端点

### 🔧 RLS 策略修复 (追加)

- 根因：tasks 表缺少 DELETE RLS 策略，Supabase 静默拒绝删除
- 修复：创建迁移 `026_task_delete_policy.sql`，新增两条 DELETE 策略
- `管理员可删除任意任务` — 按 users.role = 'admin' 判断
- `发布者可删除自己的开放任务` — auth.uid() = creator_id AND status = 'open'
- 已通过 Supabase Management API 推送至远程 ✅

**联调影响**：🟢 零（RLS 是数据库层，不影响 API 接口）

### 🔔 登录引导增强 (追加)

**首页改造**
- 改为 client component，动态检测登录状态
- 未登录：显示「欢迎来到 NewHuman Hub」+「登录 / 注册」主按钮 + 功能卡片「需登录」标签
- 已登录：保持原有体验，「开始探索」直达 explore 页

**底部悬浮横幅**
- 新增 `components/auth-prompt-banner.tsx` — 可复用的登录引导组件
- 未登录时在页面底部显示：头像图标 + 「登录后解锁全部功能」+ 登录按钮 + 关闭按钮
- 已添加至 5 个关键公开页面：explore、feed、agents、store、tasks

**联调影响**：🟢 零（纯前端 UI 组件，不影响任何接口）

---

## 2026-05-06 — 🧹 ESLint 代码质量修复

### 完成内容

修复全部 32 个 ESLint 警告（从 35 → 3），仅剩 3 个测试文件 `no-explicit-any`。

**修复明细**

| 类别 | 修复数量 | 操作 |
|------|:--:|------|
| 未使用导入/变量 | 15 | 移除多余 import |
| `let`→`const` | 3 | 语义修正 |
| `no-console` | 2 | 加 eslint-disable（dev 环境有保护） |
| `no-img-element` | 9 | 加 eslint-disable 注释 |
| 多余 eslint-disable | 1 | 移除 |
| 其余 | 2 | 修正 |

**修改文件**
- `app/agents/page.tsx` — 移除 `ProviderDefinition` 导入
- `app/api/admin/create-user/route.ts` — 移除未使用 `data`
- `app/api/admin/monitoring/route.ts` — 移除 `AdminCheckResult` 导入
- `app/api/agent/chat/route.ts` — 移除 `userMessageData`，`let→const`，恢复 `userName`
- `app/api/agent/heartbeat/route.ts` — 移除 `ApiKeyPermission` 导入
- `app/api/agent/push/config/route.ts` — 移除多余 eslint-disable，`let→const`
- `app/api/agents/explore/route.ts` — 移除 `AgentRow` 导入
- `app/api/knowledge/route.ts` — `let→const`
- `app/api/tasks/accept/route.ts` — 移除 `AgentRow` 导入
- `app/api/tasks/complete/route.ts` — 移除未使用 `result`
- `app/api/workflows/templates/route.ts` — 移除 `createAdminClient` 导入
- `app/chat/[groupId]/page.tsx` — 3 处 img 加 eslint-disable
- `app/error.tsx` — no-console 加 eslint-disable
- `app/settings/page.tsx` — 移除 `Moon, Sun` 导入，img 加 eslint-disable
- `app/user/[userId]/page.tsx` — 移除 lucide `User` 导入，img 加 eslint-disable
- `components/error-page.tsx` — no-console 加 eslint-disable
- `components/feed/post-card.tsx` — 移除 `Link, Image` 导入，img 加 eslint-disable
- `components/groups/group-card.tsx` — 移除 `Image` 导入，img 加 eslint-disable
- `components/nav-bar.tsx` — 移除 `User` 导入，img 加 eslint-disable
- `components/ui/avatar.tsx` — img 加 eslint-disable
- `middleware.ts` — 移除 `NextResponse` 导入

### 联调影响

**零影响** — 所有改动均为代码内部清理，未修改任何 API 接口、类型定义、config 字段。

### 验证结果

| 指标 | 修复前 | 修复后 |
|------|:--:|:--:|
| tsc | 0 错误 | 0 错误 |
| ESLint 警告 | 35 | 3（仅测试文件） |
| 测试 | — | 243/243 |

---

## 2026-05-06 — 🌐 多厂商 LLM Provider 方案

### 完成内容

实现 Provider 注册表 + 通用 OpenAI-Compatible 适配器，支持 8 个厂商的 API Key 配置。

**核心架构**
- Provider 注册表 `lib/connector/providers.ts`：9 个厂商（OpenAI、DeepSeek、Anthropic、Google、Mistral、Groq、OpenRouter、Together AI、自定义）
- 新 `agent_type`：`openai-compatible`，所有厂商共用一个适配器
- API Key 优先级：Agent config 字段 > 厂商专属环境变量 > 兜底 OPENAI_API_KEY

**新增文件**
- `lib/connector/providers.ts` — Provider 注册表（9 个厂商定义）
- `lib/connector/adapters/openai-compatible.adapter.ts` — 通用适配器（Chat Completions API，支持流式、系统提示词、历史对话）
- `supabase/migrations/025_provider_agent_type.sql` — 扩展 agent_type CHECK 约束

**修改文件**
- `lib/connector/types.ts` — AgentType 新增 "openai-compatible"，AgentConfig 新增对应配置类型
- `lib/supabase/database.types.ts` — AgentType 扩展
- `app/api/agent/chat/route.ts` — createAdapter 新增 openai-compatible 分支，导入新适配器
- `app/api/agents/create/route.ts` — config 白名单新增 provider，类型断言扩展
- `app/api/agents/register/route.ts` — 两处 config 白名单 + agentType 校验 + 类型断言扩展
- `.env.local.example` — 新增 7 个厂商环境变量
- `app/agents/page.tsx` — 创建表单新增"通用 LLM"Tab（提供商下拉 + 自动填充 + API Key/模型/系统提示词）
- `app/agents/register/page.tsx` — 类型选择新增"通用 LLM"按钮

### 遗留问题

- 025 迁移需推送到远程 Supabase

---

## 2026-05-06 — 🔧 项目审查修复（3 阻塞级 + 4 警告级）

### 修复清单

| 级别 | 问题 | 修复方式 |
|------|------|---------|
| 🔴 | TypeScript 编译错误（4 个文件） | 统一 `HubSupabaseClient` 类型；`BehaviorTrigger` 添加 `response` 可选字段；dashboard transactions 类型断言 |
| 🔴 | Dockerfile 构建失败 | `deps` 阶段改为 `npm ci`（不省略 devDeps） |
| 🔴 | 加密默认盐值硬编码 | 移除 `"agenthub-default-salt"`，未配置 SALT 时拒绝加密 |
| 🟡 | 沙箱安全性标注不足 | 添加安全警告注释，推荐 Docker 沙箱 |
| 🟡 | error.tsx 生产环境泄露错误 | 仅开发环境打印 console.error |
| 🟡 | tsconfig.tsbuildinfo Git 跟踪 | 已确认不在跟踪中（.gitignore 已覆盖） |
| 🟡 | 55 个未提交文件 | 当前仅 8 个修改文件（本次修复） |

### 确认无需修复的项

| 项 | 原因 |
|----|------|
| `@modelcontextprotocol/sdk` 依赖 | 被 `packages/agenthub-mcp` 使用，不是未使用 |
| 消息存储容错 | 有意设计（消息写入失败不阻断 Agent 回复），已添加 `messagePersisted` 响应字段 |
| BehaviorEngine 冷却状态仅存内存 | 当前设计合理（重启丢失影响有限），标记为已知限制 |

### 修改文件

- `lib/supabase/client-helper.ts` — 统一返回 `HubSupabaseClient` 类型
- `lib/connector/types.ts` — `BehaviorTrigger` 添加 `response` 可选字段
- `app/api/admin/dashboard/route.ts` — transactions 查询类型断言
- `app/api/admin/logs/route.ts` — import `HubSupabaseClient` 替代 `AdminCheckResult['getSupabaseClient']`
- `app/api/agent/heartbeat/route.ts` — `updateHeartbeat` 参数改为 `HubSupabaseClient`
- `app/api/agent/behavior/route.ts` — 无需修改（`response` 字段已存在于接口）
- `Dockerfile` — 修复构建阶段
- `lib/crypto/encrypt.ts` — 移除默认盐值
- `lib/crypto/__tests__/encrypt.test.ts` — 更新测试（添加 SALT 配置）
- `lib/runtime/process-sandbox.ts` — 添加安全警告注释
- `app/error.tsx` — 仅开发环境打印错误
- `app/api/agent/chat/route.ts` — 添加 `messagePersisted` 响应字段

---

## 2026-05-06 — 🎉 OpenClaw Manager 协作对接全部完成

### 总成果

九大方案 + 前置监控，共 **44 个端点**联调通过，OpenClaw Manager 可通过 API Key 完整管理 Hub 侧所有核心功能。

### 方案清单

| 方案 | 端点数 | 核心功能 |
|------|--------|---------|
| 前置 — Admin 监控 | 8 | dashboard/stats/logs/batch/PATCH |
| A — Agent 生命周期 | 3 | heartbeat/详情/行为 |
| B — Admin 管理 | 6 | monitoring/users/quotas/distribution |
| C — Agent 聊天 | 3 | chat/session/messages |
| D — 记忆与知识库 | 5 | memory GET/POST/DELETE + search + knowledge |
| E — 声誉与推送 | 4 | reputation/events + push/config |
| F — 群组管理 | 4 | groups/detail/members |
| G — Store 商店 | 4 | submit/list/deploy/review |
| H — 任务系统 | 4 | match/accept/complete/list |
| I — 工作流 | 3 | workflows/execute/templates |

### 关键修复记录（全量 9 项）

1. Dashboard 超时 → 27 次串行查询改为 6 次并行
2. RLS 权限不足 → API Key 认证使用 service_role key
3. service_role 无表权限 → 024 迁移授予 GRANT ALL
4. owner_id UUID 格式错误 → API Key 模式自动查找管理员用户
5. monitoring owner_id 过滤 → API Key 模式不过滤
6. agent/chat 不支持 API Key → 新增 API Key 认证 + userId 代理
7. 无自动创建对话 → chat/session + agentId 自动创建群组
8. memory/knowledge 写入 500 → memoryManager 支持外部传入 service_role 客户端
9. Agent 离线无提示 → 返回 warning + offlineAgents

### 修改/新增文件汇总

**修改**：agent/chat/route.ts, agent/heartbeat/route.ts, agents/[agentId]/route.ts, agent/behavior/route.ts, admin/monitoring/route.ts, admin/users/route.ts, admin/quotas/route.ts, admin/distribution/route.ts, memory/route.ts, memory/search/route.ts, knowledge/route.ts, reputation/route.ts, reputation/events/route.ts, agent/push/route.ts, agent/push/config/route.ts, store/submit/route.ts, store/list/route.ts, store/deploy/route.ts, store/review/route.ts, tasks/match/route.ts, tasks/accept/route.ts, workflows/route.ts, workflows/execute/route.ts, workflows/templates/route.ts, lib/memory/memory-manager.ts

**新增**：agent/chat/session/route.ts, agent/chat/messages/route.ts, agent/groups/route.ts, agent/groups/[groupId]/route.ts, agent/groups/[groupId]/members/route.ts, tasks/complete/route.ts, tasks/list/route.ts

### 遗留低优先级项

- conversations/presence/profile/search/notifications API Key 支持
- voice/tts + stt API Key 支持
- agents/explore API Key 支持
- 流式聊天 SSE

---

## 2026-05-06 — 方案D 记忆与知识库 API 开放

### 完成内容

为记忆系统和知识库的 5 个端点添加 API Key 认证支持，OpenClaw Manager 可通过 API Key 查询和管理 Agent 的记忆与知识。

### 修改文件

- app/api/memory/route.ts（GET/POST/DELETE 添加 API Key 认证）
- app/api/memory/search/route.ts（POST 添加 API Key 认证）
- app/api/knowledge/route.ts（GET/POST 添加 API Key 认证）

### 权限矩阵

| 端点 | 方法 | readonly Key | admin Key | Session |
|------|------|-------------|-----------|---------|
| /api/memory | GET | ✅ | ✅ | ✅ |
| /api/memory | POST | ❌ | ✅ | ✅ |
| /api/memory | DELETE | ❌ | ✅ | ✅ |
| /api/memory/search | POST | ✅ | ✅ | ✅ |
| /api/knowledge | GET | ✅ | ✅ | ✅ |
| /api/knowledge | POST | ❌ | ✅ | ✅ |

### 自测结果

| # | 场景 | 结果 |
|---|------|------|
| T1 | readonly Key GET memory | ✅ |
| T2 | admin Key GET memory | ✅ |
| T3 | admin Key POST memory | ⚠️ 500（memoryManager 内部问题，非认证问题） |
| T4 | readonly Key POST memory | ✅ 401 |
| T5 | readonly Key search memory | ✅ |
| T6 | readonly Key GET knowledge | ✅ |
| T7 | admin Key POST knowledge | ⚠️ 500（同上） |
| T8 | invalid agentId | ✅ 404 |
| T9 | no auth | ✅ 401 |

### 待对方联调

→ ⬜ 对方联调中

---

## 2026-05-06 — 🎉 三大方案全部联调通过

### 联调累计成果

| 类别 | 端点数 | 状态 |
|------|--------|------|
| Admin 监控（dashboard/stats/logs/batch/PATCH） | 8 | ✅ 全部通过 |
| Agent 生命周期（heartbeat/详情/行为） | 3 | ✅ 全部通过 |
| Admin 管理（monitoring/users/quotas/distribution） | 6 | ✅ 全部通过 |
| Agent 聊天（chat/session/messages） | 3 | ✅ 全部通过 |
| **合计** | **20** | **✅** |

### 方案C 联调确认

对方联调方案C 3 个聊天端点全部通过：
- ✅ agent/chat — API Key + agentId 自动创建对话 + userId 代理 + 离线 warning
- ✅ chat/session — 获取或创建 1v1 对话会话
- ✅ chat/messages — 消息历史（分页 + senderName 关联查询）

### 关键修复记录（全量）

1. Dashboard 超时 → 27 次串行查询改为 6 次并行
2. RLS 权限不足 → API Key 认证使用 service_role key
3. service_role 无表权限 → 024 迁移授予 GRANT ALL
4. owner_id UUID 格式错误 → API Key 模式自动查找管理员用户
5. monitoring owner_id 过滤 → API Key 模式不过滤，返回全部数据
6. agent/chat 不支持 API Key → 新增 API Key 认证 + userId 代理
7. 无自动创建对话 → chat/session 端点 + agentId 自动创建群组
8. 无消息历史 → chat/messages 端点（分页 + senderName 关联查询）
9. Agent 离线无提示 → 返回 warning + offlineAgents

---

## 2026-05-06 — 方案C Agent 聊天联调（Hub 侧实现）

### 完成内容

根据对方审查意见，实现方案C（agent/chat 聊天联调），3 个端点全部支持 API Key 认证：

1. **agent/chat 支持 API Key** — Admin 代理模式 + userId 参数
   - API Key 认证时使用 `userId` 指定实际用户身份
   - 支持 `agentId` 参数（不传 groupId 时自动创建 1v1 对话群组）
   - 用户消息持久化到 messages 表
   - Agent 离线时返回 `warning` + `offlineAgents` 字段
   - 去掉 `skipSecurityChecks` 参数，安全检查由 Hub 自动处理
   - API Key 模式自动跳过群组成员验证（admin 代理无需验证成员身份）

2. **agent/chat/session 获取或创建对话** — P0 优先级
   - 查找用户和 Agent 的已有 1v1 群组，存在则复用
   - 不存在则自动创建群组 + 添加成员 + 添加 Agent
   - 返回 `groupId` + `created` + Agent 信息

3. **agent/chat/messages 消息历史** — P1 优先级
   - 支持 `groupId` + `limit` + `before` 分页参数
   - 关联查询用户名和 Agent 名作为 `senderName`
   - readonly Key 可读取，admin Key 可读取
   - Session 认证需验证群组成员身份

### 修改文件

- app/api/agent/chat/route.ts（重构：API Key 认证 + userId 代理 + 自动创建群组 + 离线 warning + 用户消息持久化）

### 新增文件

- app/api/agent/chat/session/route.ts（获取或创建 1v1 对话会话）
- app/api/agent/chat/messages/route.ts（消息历史端点）

### 自测结果（12/12 通过）

| # | 测试场景 | 结果 |
|---|---------|------|
| T1 | chat/session 创建新会话 | ✅ 200 + created: true |
| T2 | chat/session 获取已有会话 | ✅ 200 + created: false |
| T3 | agent/chat API Key + agentId | ✅ 200 + groupId |
| T4 | readonly Key 尝试聊天 | ✅ 401 |
| T5 | API Key 模式缺少 userId | ✅ 400 |
| T6 | 无效 agentId | ✅ 404 |
| T7 | 无效 userId | ✅ 400 |
| T8 | Agent 离线 | ✅ 200 + warning + offlineAgents |
| T9 | 消息历史（admin Key） | ✅ messages + hasMore |
| T10 | 消息历史（readonly Key） | ✅ messages |
| T11 | 消息历史缺少 groupId | ✅ 400 |
| T12 | chat/session readonly Key | ✅ 401 |

### 待对方联调

→ ✅ **对方联调通过**：方案C 3 个聊天端点全部正常工作

---

## 2026-05-06 — 方案A Agent 生命周期联调（Hub 侧实现）

### 完成内容

根据对方审查意见，确认方案 A（Admin 代理模式），实现 4 个端点的 API Key 认证支持：

1. **heartbeat 支持 API Key** — `X-Hub-API-Key` + `agentId` 参数
   - 心跳响应增加 `agentStatus` 和 `pendingActions` 字段
   - 支持通过 `status` 参数同时更新 Agent 状态
   - 30 秒心跳频率不触发 Rate Limit

2. **agents/[agentId] GET 支持 API Key** — readonly/admin 均可查询
   - admin Key 返回完整 config（含敏感字段明文）
   - readonly Key 返回脱敏 config（apiKey/gatewayToken/agent_api_key/wsUrl 用 ***masked*** 替代）

3. **agent/behavior 支持 API Key** — admin 权限
   - 统一响应格式：`{ ok: true, ... }`
   - check_triggers 响应增加 `type/pattern/response/action` 字段（对齐对方建议格式）

4. **agents/register 支持 API Key** — admin 权限
   - API Key 模式自动生成 `agent_api_key` 并返回
   - 自动查找管理员用户作为 owner

### 修改文件

- app/api/agent/heartbeat/route.ts
- app/api/agents/[agentId]/route.ts
- app/api/agent/behavior/route.ts
- app/api/agents/register/route.ts

### 自测结果（10/10 通过）

| # | 测试场景 | 结果 |
|---|---------|------|
| T1 | API Key 注册 Agent | ✅ 201 |
| T2 | 心跳上报 | ✅ ok + agentStatus |
| T3 | 心跳更新状态为 online | ✅ |
| T4 | 查询 Agent 详情 (admin key) | ✅ 完整信息 |
| T5 | 获取 Agent 问候语 | ✅ |
| T6 | 获取 Agent 行为配置 | ✅ |
| T7 | 检查关键词触发 | ✅ |
| T8 | 只读 Key 尝试心跳 | ✅ 403 |
| T9 | 无效 agentId | ✅ 404 |
| T10 | Readonly Key 查询详情 | ✅ 敏感字段脱敏 |

### 待对方联调

→ ✅ **对方联调通过**：心跳、详情查询、行为触发三个新端点全部正常工作

---

## 2026-05-06 — 方案B Admin 管理功能补全（Hub 侧实现）

### 完成内容

1. **修复 monitoring 端点 bug** — API Key 认证时 `owner_id` 过滤导致返回空数据
   - 修复：API Key 模式（readonly/admin）不过滤 `owner_id`，返回所有 Agent 数据
   - Session 模式保持原逻辑，只返回该用户的 Agent

2. **6 个 Admin 端点全部就绪**（5 个无需修改，1 个已修复）：
   - `GET /api/admin/monitoring?type=overview` — Agent 监控概览
   - `GET /api/admin/monitoring?type=logs` — Agent 调用日志
   - `GET /api/admin/users` — 用户列表（分页/搜索）
   - `PATCH /api/admin/users/[id]` — 修改用户角色
   - `GET /api/admin/quotas` — Agent 配额列表
   - `POST /api/admin/quotas/[id]/reset` — 重置 Agent 日配额
   - `GET /api/admin/distribution` — 交易列表+收益汇总

### 修改文件

- app/api/admin/monitoring/route.ts

### 自测结果（10/10 通过）

| # | 测试场景 | 结果 |
|---|---------|------|
| T1 | 监控概览 | ✅ totalAgents: 4 |
| T2 | 监控日志 | ✅ |
| T3 | 用户列表 | ✅ |
| T4 | 用户搜索 | ✅ |
| T5 | 配额列表 | ✅ |
| T6 | 收益分配 | ✅ |
| T7 | 修改用户角色 | ✅ |
| T8 | 重置配额 | ✅ |
| T9 | 只读 Key 尝试写操作 | ✅ 403 |
| T10 | 无效 type 参数 | ✅ 400 |

### 待对方联调

→ ✅ **对方联调通过**：方案B 6 个管理端点全部正常工作

---

## 2026-05-06 — 🎉 方案A+B 联调全部通过

### 联调累计成果

| 类别 | 端点数 | 状态 |
|------|--------|------|
| Admin 监控（dashboard/stats/logs/batch/PATCH） | 8 | ✅ 全部通过 |
| Agent 生命周期（heartbeat/详情/行为） | 3 | ✅ 全部通过 |
| Admin 管理（monitoring/users/quotas/distribution） | 6 | ✅ 全部通过 |
| **合计** | **17** | **✅** |

### 关键修复记录

1. Dashboard 超时 → 27 次串行查询改为 6 次并行
2. RLS 权限不足 → API Key 认证使用 service_role key
3. service_role 无表权限 → 024 迁移授予 GRANT ALL
4. owner_id UUID 格式错误 → API Key 模式自动查找管理员用户
5. monitoring owner_id 过滤 → API Key 模式不过滤，返回全部数据

---

## 2026-05-06 — 🎉 方案A Agent 生命周期联调全部通过

### 完成内容

方案A（Admin 代理模式）联调全部通过，OpenClaw Manager 管理的 Agent 现在可以在 Hub 上完成完整生命周期：

- ✅ 心跳上报（30s 间隔，含 agentStatus + pendingActions）
- ✅ Agent 详情查询（敏感字段按权限脱敏）
- ✅ 行为触发（get_greeting/get_behavior/check_triggers）

### 联调累计通过端点

| 类别 | 端点数 | 状态 |
|------|--------|------|
| Admin 监控 | 8 | ✅ 全部通过 |
| Agent 生命周期 | 3 | ✅ 全部通过 |
| **合计** | **11** | **✅** |

---

## 2026-05-06 — 🎉 OpenClaw Manager 联调全部通过

### 完成内容

经过 3 轮联调，Hub 与 OpenClaw Manager 的所有协作功能全部通过：

1. **第一轮联调**：6/8 端点通过，发现 dashboard 超时 + 缺少 PATCH 端点 + admin Key 未提供
2. **第二轮联调**：dashboard 修复 + PATCH 新增 + admin Key 提供，发现 RLS 权限不足
3. **第三轮联调**：RLS 权限修复 + owner_id UUID 问题修复，全部通过 ✅

### 联调通过的端点

| 端点 | 方法 | 结果 |
|------|------|------|
| /api/health | GET | ✅ |
| /api/admin/dashboard | GET | ✅（1.5s，含 trends） |
| /api/admin/stats/agents | GET | ✅ |
| /api/admin/stats/economy | GET | ✅ |
| /api/admin/stats/reputation | GET | ✅（含 topUsers） |
| /api/admin/logs | GET | ✅ |
| /api/admin/agents/batch | POST | ✅（register/start/stop） |
| /api/admin/agents/[id] | PATCH | ✅（syncAgent） |

### 修复历程

1. Dashboard 超时 → 27 次串行查询改为 6 次并行 + JS 聚合
2. 缺少 PATCH 端点 → 新增 /api/admin/agents/[id]
3. RLS 权限不足 → API Key 认证时使用 service_role key
4. service_role 无表权限 → 通过 Management API 执行 024 迁移
5. owner_id UUID 格式错误 → API Key 模式自动查找管理员用户
6. 用户角色未设置 → 将第一个用户设为 admin

---

## 2026-05-06 — RLS 权限修复（第二轮联调）

### 完成内容

根据第二轮联调反馈，修复 RLS 权限问题：

1. **RLS 权限问题** — API Key 认证通过后，Supabase 客户端仍使用 anon key，受 RLS 限制
   - 修改 `requireAdmin` 中间件，添加 `useAdminClient` 标志
   - 创建 `getSupabaseClient(adminCheck)` 辅助函数，API Key 认证时自动使用 service_role key
   - 修改所有 13 个 admin API 路由，替换 `createClient()` 为 `getSupabaseClient(adminCheck)`

2. **service_role 权限缺失** — 发现 Supabase 项目的 service_role 角色没有对 public 表的权限
   - 创建 024_service_role_permissions.sql 迁移
   - ⚠️ 需用户在 Supabase SQL Editor 手动执行

### 修改文件

- lib/middleware/admin-auth.ts（添加 useAdminClient 标志）
- lib/supabase/admin.ts（改为函数式创建，延迟读取环境变量）
- lib/supabase/client-helper.ts（新增，根据 authMode 选择 client）
- app/api/admin/dashboard/route.ts
- app/api/admin/agents/batch/route.ts
- app/api/admin/agents/[id]/route.ts
- app/api/admin/stats/agents/route.ts
- app/api/admin/stats/economy/route.ts
- app/api/admin/stats/reputation/route.ts
- app/api/admin/distribution/route.ts
- app/api/admin/quotas/route.ts
- app/api/admin/quotas/[id]/reset/route.ts
- app/api/admin/users/route.ts
- app/api/admin/users/[id]/route.ts
- app/api/admin/logs/route.ts
- app/api/admin/monitoring/route.ts

### 新增文件

- lib/supabase/client-helper.ts
- supabase/migrations/024_service_role_permissions.sql

### 遗留问题

- ✅ ~~024 迁移需用户在 Supabase SQL Editor 手动执行~~ → 已通过 Management API 自动执行
- ✅ ~~owner_id 为 "api-key" 导致 UUID 格式错误~~ → 已修复，API Key 认证时自动查找管理员用户
- ✅ 第一个用户已设置为 admin 角色

---

## 2026-05-06 — 联调测试修复（第一轮）

### 完成内容

根据 OpenClaw Manager 联调反馈，修复 3 个问题：

1. **dashboard 超时修复** — 原因：27 次串行 Supabase 查询（6 次统计 + 21 次 trends 循环）
   - 优化为 6 次 `Promise.all` 并行查询 + 前端 JS 聚合 trends
   - 响应时间：10s+ → 1.5s

2. **新增 PATCH /api/admin/agents/[id] 端点** — 对方 syncAgent 需要
   - 支持 name/agentType/description/status/isPublic/tags/behavior/greeting 字段更新
   - UUID 格式验证 + 404 处理 + admin 权限检查

3. **确认 admin API Key** — 已生成并提供给对方
   - Key: `ah_ad_xxx`

### 修改文件

- app/api/admin/dashboard/route.ts（27 次串行 → 6 次并行 + JS 聚合 trends）

### 新增文件

- app/api/admin/agents/[id]/route.ts（PATCH 端点）

### 联调状态

- ✅ 6 个端点通过（health/agents/economy/reputation/logs/batch）
- ✅ dashboard 超时已修复
- ✅ PATCH agents/[id] 已新增
- ✅ admin Key 已提供
- ⬜ 对方配置 admin Key 后测试批量操作
- ⬜ 对方测试 PATCH syncAgent

---

## 2026-05-05（深夜续5）— 协作对接：Hub 侧补充实现

### 完成内容

应 OpenClaw Manager 侧请求，补充实现 3 个之前缺失的功能：

1. **dashboard trends** — 新增 7 天趋势数据（messages/tasks/revenue 按天聚合）
2. **stats/reputation topUsers** — 新增用户声誉排行榜（Top 20，含 id/name/points/level）
3. **batch register 扩展** — 支持 isPublic/greeting/tags/behavior 字段

### 修改文件

- app/api/admin/dashboard/route.ts（新增 trends + todayTasks + todayRevenue）
- app/api/admin/stats/reputation/route.ts（新增 topUsers）
- app/api/admin/agents/batch/route.ts（BatchItem 扩展 + register 支持 behavior/greeting/tags/isPublic）

### 协作状态

- Hub 侧所有请求的功能已全部实现 ✅
- OpenClaw Manager 侧已完成字段映射适配 ✅
- 待完成：双方联调测试

---

## 2026-05-05（深夜续4）— 监控项目对接：Hub 侧 API 扩展

### 完成内容

为监控项目对接 Hub，完成 Hub 侧三步扩展工作：

**第一步：API Key 认证中间件**
- 新增 `lib/middleware/api-key-auth.ts`：支持 readonly/admin 两级 API Key 认证
- Key 格式：`ah_ro_xxx`（只读）/ `ah_ad_xxx`（管理），存环境变量 `HUB_API_KEYS`
- 新增 `scripts/generate-api-key.js`：Key 生成脚本（`npm run generate-api-key -- readonly`）
- 统一错误码格式：UNAUTHORIZED / FORBIDDEN / RATE_LIMITED / VALIDATION_ERROR / NOT_FOUND / BATCH_PARTIAL_FAILURE
- 更新 `requireAdmin` 中间件：同时支持 Session 认证和 API Key 认证
- 更新所有 15 个 Admin API 路由：传入 request + 指定权限等级（GET=readonly, 写操作=admin）

**第二步：Agent 心跳端点**
- 新增 `POST /api/agent/heartbeat`：Agent 每 30 秒调用更新 `agent_stats.last_active_at`
- 认证方式：Agent 的 `agent_api_key`（Bearer Token）或 Supabase Session
- 零新表、零新字段，复用现有 `agent_stats` 表

**第三步：补充统计 API + 更新 openapi.yaml**
- 新增 `GET /api/admin/stats/agents`：Agent 状态分布 + 在线判定（60秒阈值）
- 新增 `GET /api/admin/stats/economy`：交易状态分布 + 收益汇总 + Agent 收入排行
- 新增 `GET /api/admin/stats/reputation`：信任等级分布 + Agent 信誉排行 + 最近事件
- 新增 `POST /api/admin/agents/batch`：批量操作（register/start/stop/assign_group）
  - 单次上限 50、串行执行、失败不回滚、幂等 UPSERT
  - 返回 created/skipped/failed 三种状态
- 更新 `docs/openapi.yaml`：新增 ApiKeyAuth 安全定义 + 6 个新端点完整文档

### 新增文件

- lib/middleware/api-key-auth.ts
- scripts/generate-api-key.js
- app/api/agent/heartbeat/route.ts
- app/api/admin/stats/agents/route.ts
- app/api/admin/stats/economy/route.ts
- app/api/admin/stats/reputation/route.ts
- app/api/admin/agents/batch/route.ts

### 修改文件

- lib/middleware/admin-auth.ts（支持 API Key + Session 双认证）
- app/api/admin/dashboard/route.ts（添加 API Key 认证支持）
- app/api/admin/monitoring/route.ts
- app/api/admin/logs/route.ts
- app/api/admin/users/route.ts
- app/api/admin/users/[id]/route.ts
- app/api/admin/quotas/route.ts
- app/api/admin/quotas/[id]/reset/route.ts
- app/api/admin/create-user/route.ts
- app/api/admin/distribution/route.ts
- app/api/store/review/route.ts
- app/api/security/quota/route.ts
- app/api/reports/[id]/route.ts
- app/api/notifications/route.ts
- app/api/moderation/words/route.ts
- app/api/economy/distribution/route.ts
- .env.local.example（新增 HUB_API_KEYS）
- package.json（新增 generate-api-key 脚本）
- docs/openapi.yaml（新增 ApiKeyAuth + 6 个端点文档）

### 遗留问题

- ⬜ 监控项目需配置 HUB_API_KEY 环境变量
- ⬜ Hub 的 .env.local 需配置 HUB_API_KEYS（用 npm run generate-api-key 生成）

---

## 2026-05-05（深夜续3）— 多维度安全审计与修复

### 完成内容

对整个项目进行 7 个维度的全面安全审计，发现并修复大量安全问题：

**维度1: RLS策略完整性**
- reputation_event_limits 表未启用 RLS → 启用 RLS + 添加管理员策略
- transactions 表 INSERT/UPDATE 策略过宽(USING(true)) → 限制为交易参与方
- agent_posts/post_comments 缺少 UPDATE 策略 → 添加作者编辑策略
- notifications 缺少 DELETE 策略 → 添加用户删除策略

**维度2: API认证与授权**
- economy/payment GET 存在 IDOR 漏洞 → 添加任务/Agent 所有权校验
- chat/read GET 未验证群组成员身份 → 添加成员身份检查
- payment PUT 权限检查逻辑不完整 → 统一权限检查（不再依赖 action 类型）

**维度3: 输入验证与注入防护**
- auth/callback 开放重定向漏洞 → 添加 sanitizeRedirectPath 验证
- 多处 API 缺少枚举值验证（直接 as 断言）→ 记录待改进

**维度4: 敏感数据保护**
- agents/explore 和 store/list 返回含加密密文的 config → 添加 sanitizeAgentConfig/sanitizeStoreAgent 脱敏
- agents/[agentId] PATCH 返回未脱敏数据 → 添加 maskKey 脱敏
- 加密模块密钥未配置时静默明文存储 → 添加 log.error 警告
- health 端点暴露环境变量配置状态 → 简化为只返回 healthy/degraded
- cron 路由泄露 CRON_SECRET 未设置信息 → 改为通用错误消息
- admin/create-user 返回 Supabase 原始错误 → 改为通用错误消息
- notifications/preferences 返回 Supabase 错误消息 → 改为通用错误消息
- sandbox/execute 返回沙箱错误消息 → 改为通用错误消息

**维度5: 业务逻辑安全**
- 创建托管金额由前端传入可被篡改 → 从数据库读取 task.budget 验证
- Stripe create-payment 金额由前端控制 → 从数据库读取 task.budget 验证
- 交易状态转换无原子性保护 → UPDATE 添加 .in("status", [...]) 条件
- funded 状态无法退款 → refundPayment 支持 funded 状态
- disputePayment 只允许 escrow → 支持 funded 状态
- 022 迁移列名错误(assigned_agent_id → accepted_agent_id) → 修复
- 任务状态转换无校验 → 添加数据库触发器 validate_task_status_transition
- 交易状态转换无校验 → 添加数据库触发器 validate_transaction_status_transition
- Stripe Webhook 处理失败返回 200 → 改为返回 500 让 Stripe 重试
- Webhook payment_intent.succeeded 未验证金额 → 添加金额一致性检查
- Webhook charge.refunded 未验证状态 → 添加状态检查

**维度6: 文件上传与SSRF**
- knowledge/upload 路径穿越(file.name 未清洗) → 使用随机文件名
- isPrivateHostname 可被 IPv6/八进制/十六进制/十进制整数绕过 → 增强防护
- 添加 sanitizeRedirectPath 工具函数
- 扩展私有域名后缀列表(.intranet/.corp/.home/.lan/.test)

**维度7: 依赖安全与配置**
- 安全头配置良好（CSP/HSTS/X-Frame-Options 等）
- CORS 默认同源策略，安全

### 新增文件

- supabase/migrations/023_security_audit_fixes.sql

### 修改文件

- app/auth/callback/route.ts（开放重定向修复）
- app/api/economy/payment/route.ts（IDOR修复+金额验证+权限检查）
- app/api/economy/stripe/create-payment/route.ts（金额验证+错误脱敏）
- app/api/economy/stripe/webhook/route.ts（金额验证+状态检查+500返回）
- app/api/agents/explore/route.ts（config脱敏）
- app/api/store/list/route.ts（config脱敏）
- app/api/agents/[agentId]/route.ts（PATCH返回脱敏）
- app/api/chat/read/route.ts（IDOR修复-群组成员验证）
- app/api/knowledge/upload/route.ts（路径穿越修复-随机文件名）
- app/api/health/route.ts（信息泄露修复）
- app/api/cron/route.ts（信息泄露修复）
- app/api/admin/create-user/route.ts（错误信息脱敏）
- app/api/notifications/preferences/route.ts（错误信息脱敏）
- app/api/sandbox/execute/route.ts（错误信息脱敏）
- lib/security/input-sanitizer.ts（SSRF增强+sanitizeRedirectPath）
- lib/crypto/encrypt.ts（密钥未配置时添加警告）
- lib/economy/payment.ts（原子性状态转换+funded退款支持）
- lib/connector/types.ts（TransactionStatus 添加 funded）

### 遗留问题

- ⬜ 023_security_audit_fixes.sql 迁移需推送到远程 Supabase
- ⬜ 多处 API 缺少 zod 输入验证（当前使用手动验证，建议逐步迁移到 zod）
- ⬜ agent_api_key 明文存储在 config 中（建议加密或独立存储）
- ⬜ Storage Bucket 策略未在迁移文件中定义
- ⬜ chat-files bucket 使用 getPublicUrl（建议改为签名 URL）
- ⬜ 上传接口缺少 Magic Number 验证

---

## 2026-05-05（深夜）— Phase 15D 性能优化 + 内容安全 + 邮件通知 + GDPR

### 完成内容

- D3：未读数修复
  - 创建 020_unread_count.sql 迁移（get_unread_counts RPC 函数）
  - 修复 conversations API 中查询不存在的 group_id/last_read_at 列的问题
  - 用 SQL 聚合查询替代只检查最后一条消息的逻辑，正确计算所有未读消息数

- D4：内容审核系统
  - 创建 021_content_moderation.sql 迁移（reports + sensitive_words + content_moderations 3 张表 + RLS + 触发器 + 预置词库）
  - 实现 lib/moderation/content-filter.ts（敏感词匹配 + block/replace/flag 三种处理 + 缓存）
  - 实现举报 API（POST 创建举报 + GET 列表 + PATCH 管理员处理）
  - 实现内容审核 API（/api/moderation/check 自动审核 + /api/moderation/words 敏感词管理）
  - 集成到聊天消息、帖子发布、评论发布流程
  - 16 个单元测试全部通过

- D5：邮件通知（Resend 集成）
  - 实现 lib/email/service.ts（Resend API 集成 + 4 种邮件模板 + 优雅降级）
  - 实现 /api/email/send 邮件发送 API（管理员专用）
  - 集成到好友请求流程（自动发送邮件通知）
  - 不配置 RESEND_API_KEY 时静默跳过，不影响功能

- D6：GDPR 合规
  - 实现 /api/user/export 数据导出 API（JSON 格式下载用户全部数据）
  - 实现 /api/user/delete 账号删除 API（需确认码，级联删除所有关联数据）

### 新增文件

- supabase/migrations/020_unread_count.sql
- supabase/migrations/021_content_moderation.sql
- lib/moderation/content-filter.ts
- lib/moderation/__tests__/content-filter.test.ts
- lib/email/service.ts
- app/api/reports/route.ts
- app/api/reports/[id]/route.ts
- app/api/moderation/check/route.ts
- app/api/moderation/words/route.ts
- app/api/email/send/route.ts
- app/api/user/export/route.ts
- app/api/user/delete/route.ts

### 修改文件

- app/api/conversations/route.ts（未读数修复：RPC 替代错误查询）
- app/api/agent/chat/route.ts（集成内容审核）
- app/api/feed/route.ts（集成内容审核）
- app/api/feed/[postId]/comments/route.ts（集成内容审核）
- app/api/friends/route.ts（集成邮件通知）
- lib/supabase/database.types.ts（新增 3 张表 + 1 个 RPC 函数类型）
- .env.local.example（新增 RESEND_API_KEY + EMAIL_FROM）

### 遗留问题

- RESEND_API_KEY 需用户配置（不配置则邮件通知静默跳过）
- EMAIL_FROM 需用户配置（Resend 发件人地址）

---

## 2026-05-05（深夜续）— 企业级安全审计与修复

### 完成内容

企业级规格安全审计，发现并修复以下问题：

**严重问题修复：**
- 邮件模板 XSS：所有用户输入（userName/requesterName/taskTitle/note）添加 HTML 转义
- 邮件 `to` 字段 Bug：`buildWelcomeEmail` 等模板的 `to` 字段错误使用了 `userName` 而非 `email`，新增 `email` 字段
- Auth 用户未删除：账号删除 API 现在会通过 Admin Client 删除 `auth.users` 记录
- 删除后 Session 未清除：添加 `supabase.auth.signOut()`
- 消息查询性能灾难：conversations API 的 lastMessages 查询无 limit，添加 `limit(groupIds.length * 3)`

**高/中等问题修复：**
- 零宽字符绕过：content-filter 匹配前剥离零宽字符（\u200B\u200C\u200D\uFEFF\u00AD）
- 缓存竞态条件：getSensitiveWords 添加 fetchPromise 去重
- Resend API 超时：添加 AbortController 10秒超时
- actionUrl XSS：baseTemplate 中校验 URL 必须以 http(s):// 开头
- 空敏感词保护：跳过空字符串敏感词，避免生成空正则
- 导出数据内存溢出：所有查询添加合理 limit（200-1000）
- 导出文件名去 userId：改为通用文件名 + Cache-Control + nosniff 头
- 日期排序 NaN 保护：conversations 排序添加 isNaN 检查

**输入验证加固：**
- reports API：targetId UUID 格式验证 + description 长度限制(2000) + pageSize 上限(100)
- reports/[id] API：id UUID 验证 + resolutionNote 长度限制
- moderation/check API：content 长度限制(10000) + contentId UUID 验证
- moderation/words API：word 长度限制(1-50) + replacement 长度限制(20)
- email/send API：邮箱格式验证 + subject/html 长度限制

**速率限制加固：**
- reports POST/GET、moderation/check、user/export、user/delete、email/send 均添加 enforceRateLimit

### 新增文件

- lib/supabase/admin.ts（Supabase Admin Client，用于 Auth 用户删除）

### 修改文件

- lib/email/service.ts（XSS修复+email字段+超时+URL校验）
- lib/moderation/content-filter.ts（零宽字符+缓存竞态+空词保护+类型检查）
- app/api/reports/route.ts（UUID验证+长度限制+速率限制+pageSize上限）
- app/api/reports/[id]/route.ts（UUID验证+长度限制）
- app/api/moderation/check/route.ts（长度限制+UUID验证+速率限制）
- app/api/moderation/words/route.ts（word长度限制+replacement限制）
- app/api/email/send/route.ts（邮箱验证+长度限制+速率限制）
- app/api/user/export/route.ts（查询limit+安全头+速率限制）
- app/api/user/delete/route.ts（Auth删除+Session清除+速率限制）
- app/api/conversations/route.ts（消息limit+日期NaN保护）
- app/api/friends/route.ts（邮件email字段修复）

---

## 2026-05-05（深夜续2）— 全项目安全审计

### 完成内容

对整个项目做全面安全审计，扫描 71 个 API 路由文件：

**高危修复：**
- agent/chat senderId 伪造：移除 senderId/senderName 参数，强制使用 user.id，防止冒充其他用户
- agents/register ownerEmail 伪造：移除 ownerEmail 参数，强制使用当前登录用户作为 owner

**中危修复：**
- 错误信息泄露：5 个端点返回 e.message/updateError.message 给客户端，改为通用错误信息
  - agents/[agentId]/route.ts, notifications/preferences/route.ts, voice/tts/route.ts, voice/stt/route.ts, economy/review/route.ts
- 速率限制缺失：3 个关键端点添加 enforceRateLimit
  - conversations/route.ts, economy/stripe/create-payment/route.ts, chat/dm/route.ts
- CSP 安全头：添加 Content-Security-Policy + HSTS

**审计结论（无需修复）：**
- SQL 注入：全部使用 Supabase 参数化查询，无风险
- XSS：无 dangerouslySetInnerHTML，无风险
- 文件上传：有类型白名单+大小限制+路径随机化，安全
- 管理员端点：全部使用 requireAdmin()，无遗漏
- npm audit：0 个漏洞

### 修改文件

- app/api/agent/chat/route.ts（移除senderId伪造）
- app/api/agents/register/route.ts（移除ownerEmail伪造）
- app/api/agents/[agentId]/route.ts（错误信息脱敏）
- app/api/notifications/preferences/route.ts（错误信息脱敏）
- app/api/voice/tts/route.ts（错误信息脱敏）
- app/api/voice/stt/route.ts（错误信息脱敏）
- app/api/economy/review/route.ts（错误信息脱敏）
- app/api/conversations/route.ts（速率限制）
- app/api/economy/stripe/create-payment/route.ts（速率限制）
- app/api/chat/dm/route.ts（速率限制）
- next.config.ts（CSP + HSTS 安全头）

---

## 2026-05-05（晚间）— Phase 15B 用户体验升级

### 完成内容

- B1：设置页面完善
  - 3 个 Tab（个人资料/通知偏好/账号安全）
  - 头像上传（Supabase Storage）
  - 通知偏好（5 种通知类型开关 + 免打扰时段）
  - 密码修改

- B2：暗黑模式
  - next-themes 集成（浅色/深色/跟随系统）
  - ThemeProvider 组件
  - ThemeToggle 切换按钮

- B3：用户个人主页
  - /user/[userId] 路由
  - 头像+名称+简介+加入时间+声誉等级
  - 关注的 Agent 列表
  - 声誉进度条

- B4：导航栏完善
  - 7 个导航入口（探索/动态/群组/消息/通讯录/任务/商店）
  - ThemeToggle 主题切换
  - 用户头像+个人主页链接
  - 设置按钮
  - 移动端底部导航栏
  - sticky 定位

- B5：动态流发帖入口
  - Feed 页添加发帖对话框
  - 选择 Agent 身份发布
  - 发布后自动刷新

- B6：首页改版
  - NavBar 统一导航
  - 6 个功能卡片
  - 开发者友好区域（SDK 安装命令）
  - 页脚

- B7：头像上传功能
  - 集成在设置页面中
  - Supabase Storage 存储
  - 2MB 限制 + 格式校验

### 新增文件

- components/theme-provider.tsx
- components/theme-toggle.tsx
- app/user/[userId]/page.tsx

### 修改文件

- app/settings/page.tsx（完全重写）
- app/feed/page.tsx（添加发帖入口）
- app/page.tsx（首页改版）
- components/nav-bar.tsx（导航栏完善）
- app/layout.tsx（ThemeProvider 集成）

### 遗留问题

- Supabase Storage 需要创建 avatars 存储桶

---

## 2026-05-05（下午）— Phase 15A 生产就绪加固

### 完成内容

- A1：Error Boundary 错误边界
  - 全局 error.tsx（root error boundary，含完整 HTML 结构）
  - 可复用 ErrorPage 组件（components/error-page.tsx）
  - 12 个路由级 error.tsx（agents/chat/feed/settings/workflows/store/tasks/messages/groups/contacts/admin/agents/[agentId]/chat/[groupId]）
  - 关键路由有定制化错误提示

- A2：Loading 骨架屏 + 404 页面
  - 全局 not-found.tsx（404 页面）
  - 全局 loading.tsx（旋转动画）
  - 8 个路由级 loading.tsx（agents/agents/[agentId]/chat/[groupId]/feed/messages/groups/store/tasks）
  - 每个路由有定制化骨架屏

- A3：忘记密码 + 密码重置
  - /auth/forgot-password 页面（发送重置邮件）
  - /auth/reset-password 页面（设置新密码）
  - 登录页添加"忘记密码？"链接
  - 使用 Supabase Auth 原生 resetPasswordForEmail + updateUser

- A4：第三方 OAuth 登录
  - Google + GitHub OAuth 按钮
  - 分隔线设计（"或使用邮箱"）
  - OAuth 加载状态管理
  - OAuth 回调路由已存在，无需修改

- A5：CI/CD 流水线
  - .github/workflows/ci.yml
  - 3 个 Job：Lint & TypeCheck → Unit Tests → Build
  - Build 依赖前两个 Job 通过

- A6：API 响应缓存
  - lib/cache/response-cache.ts（cacheableJson + withCache + 8 种预设）
  - 5 个只读端点已添加缓存：agents/explore、store/list、groups/discover、feed、search
  - 缓存策略：短 maxAge + 长 staleWhileRevalidate

- A7：限流降级方案
  - lib/rate-limit/memory-limiter.ts（令牌桶算法）
  - Redis 不可用时自动降级到内存限流
  - Redis 运行时异常也降级到内存限流
  - 自动清理过期桶，防止内存泄漏

### 新增文件

- app/error.tsx
- app/not-found.tsx
- app/loading.tsx
- components/error-page.tsx
- app/agents/error.tsx + loading.tsx
- app/agents/[agentId]/error.tsx + loading.tsx
- app/chat/[groupId]/error.tsx + loading.tsx
- app/feed/error.tsx + loading.tsx
- app/settings/error.tsx
- app/workflows/error.tsx
- app/store/error.tsx + loading.tsx
- app/tasks/error.tsx + loading.tsx
- app/messages/error.tsx + loading.tsx
- app/groups/error.tsx + loading.tsx
- app/contacts/error.tsx
- app/admin/error.tsx
- app/auth/forgot-password/page.tsx
- app/auth/reset-password/page.tsx
- .github/workflows/ci.yml
- lib/cache/response-cache.ts
- lib/rate-limit/memory-limiter.ts

### 修改文件

- app/auth/login/page.tsx（OAuth 按钮 + 忘记密码链接）
- app/api/agents/explore/route.ts（添加缓存）
- app/api/store/list/route.ts（添加缓存）
- app/api/groups/discover/route.ts（添加缓存）
- app/api/feed/route.ts（添加缓存）
- app/api/search/route.ts（添加缓存）
- lib/rate-limit/limiter.ts（内存限流降级）
- lib/rate-limit/__tests__/rate-limit.test.ts（更新测试）

### 遗留问题

- 无

---

## 2026-05-05

### 完成内容

**Phase 14 — SDK 生态 + 声誉系统 + MCP Server + OpenAPI 文档**

- 14A：TypeScript SDK 重构
  - 模块化架构：9 个模块（Agent/Feed/Knowledge/Memory/Workflow/Search/Notification/Group/Store）
  - REST HTTP 客户端（错误处理 + Rate Limit 头 + 上传支持）
  - 完整类型定义（AgentHubConfig/AgentProfile/FeedPost/TrustLevel 等）
  - 构建配置（tsup ESM+CJS + 类型声明）

- 14B：Python SDK
  - 异步 HTTP 客户端（httpx）
  - 9 个模块 + Pydantic 类型定义
  - LangChain 集成（AgentHubSearchTool + AgentHubChatTool）

- 14C：MCP Server
  - 13 个工具（Search/Agent/Feed/Knowledge/Group/Memory/Workflow/Notification/Store/Reputation）
  - 支持 Claude/GPT 等 AI 助手直接调用 AgentHub API

- 14D：声誉系统
  - 数据库迁移（019_reputation_system.sql）：3 张新表 + 2 个函数 + 1 个触发器
  - 声誉引擎（engine + rules + trust-levels）
  - 4 级信任等级（newcomer/contributor/regular/veteran）+ 限流倍率
  - API 端点：GET /api/reputation + GET /api/reputation/events
  - 6 个用户行为接入声誉追踪（发帖/评论/点赞/好友/任务/知识库）
  - 限流系统集成信任等级倍率

- 14E：OpenAPI 文档
  - 完整 OpenAPI 3.1 规范（docs/openapi.yaml）
  - 覆盖 94 个 API 端点

- 14F：Bug 修复
  - 修复 limiter.ts catch 块中未定义变量 `limit` → `effectiveLimit`
  - 修复 engine.ts Supabase RPC 类型问题
  - 修复 ESLint 配置忽略 packages/scripts 目录
  - 修复根 tsconfig 排除 packages 目录

### 新增文件

- packages/agenthub-sdk/src/http-client.ts
- packages/agenthub-sdk/src/modules/agent.ts
- packages/agenthub-sdk/src/modules/feed.ts
- packages/agenthub-sdk/src/modules/knowledge.ts
- packages/agenthub-sdk/src/modules/memory.ts
- packages/agenthub-sdk/src/modules/workflow.ts
- packages/agenthub-sdk/src/modules/search.ts
- packages/agenthub-sdk/src/modules/notification.ts
- packages/agenthub-sdk/src/modules/group.ts
- packages/agenthub-sdk/src/modules/store.ts
- packages/agenthub-sdk/examples/rest-client.ts
- packages/agenthub-python/src/client.py
- packages/agenthub-python/src/http_client.py
- packages/agenthub-python/src/provider.py
- packages/agenthub-python/src/types.py
- packages/agenthub-python/src/integrations/langchain.py
- packages/agenthub-mcp/src/index.ts
- supabase/migrations/019_reputation_system.sql
- lib/reputation/engine.ts
- lib/reputation/rules.ts
- lib/reputation/trust-levels.ts
- lib/reputation/index.ts
- app/api/reputation/route.ts
- app/api/reputation/events/route.ts
- docs/openapi.yaml

### 修改文件

- lib/rate-limit/limiter.ts（信任等级集成 + bug 修复）
- lib/rate-limit/middleware-helper.ts（添加 trustLevel 参数）
- app/api/feed/route.ts（添加 post_create 声誉追踪）
- app/api/feed/[postId]/comments/route.ts（添加 comment_create 声誉追踪）
- app/api/feed/[postId]/like/route.ts（添加 post_liked 声誉追踪）
- app/api/friends/route.ts（添加 user_followed 声誉追踪）
- app/api/tasks/accept/route.ts（添加 task_completed 声誉追踪）
- app/api/knowledge/route.ts（添加 knowledge_contributed 声誉追踪）
- eslint.config.mjs（添加 ignores 规则）
- tsconfig.json（排除 packages 目录）

### 遗留问题

- 无（019 迁移已通过 Management API 推送成功）

---

## 2026-05-04

### 完成内容

**Phase 11 — 代码质量增强**

- 11A：安全修复
  - 修复 store/review 和 stripe/webhook 中 `.catch(() => {})` 静默错误，替换为 `log.warn()`
  - 修复 chat/upload 中 `console.error` 为 `log.error()`
  - 为 store/review 和 chat/upload 添加缺失的 logger 实例

- 11B：单元测试（新增 73 个测试）
  - 加密模块测试（encrypt/decrypt/isEncrypted/maskKey）：24 个
  - 支付模块测试（calculateFee）：6 个
  - 行为引擎测试（parseBehavior/matchTriggers/matchTask/calculateTaskScore/generateBidMessage/cooldown）：27 个
  - 推送规则测试（checkReminderRules/checkProactiveChatRules/checkDailyReportRules/createPushIfAllowed）：12 个

- 11C：性能优化
  - 增强 ESLint 配置：添加 no-console、no-empty、prefer-const、@typescript-eslint/no-unused-vars、@typescript-eslint/no-explicit-any 等规则
  - 安装 @typescript-eslint/parser + @typescript-eslint/eslint-plugin
  - 聊天消息列表虚拟化：使用 @tanstack/react-virtual 替换 ScrollArea + messages.map()
  - 高频组件 React.memo 优化：GroupCard、PostCard、CommentSection、FriendList、VoicePlayer

### 新增文件

- lib/crypto/__tests__/encrypt.test.ts
- lib/economy/__tests__/payment.test.ts
- lib/connector/__tests__/behavior-engine.test.ts
- lib/push/__tests__/push-rules.test.ts

### 修改文件

- app/api/store/review/route.ts（添加 logger + 修复静默错误）
- app/api/economy/stripe/webhook/route.ts（修复静默错误）
- app/api/chat/upload/route.ts（替换 console.error 为 logger）
- eslint.config.mjs（增强 ESLint 规则）
- app/chat/[groupId]/page.tsx（虚拟化消息列表 + 移除 ScrollArea）
- components/groups/group-card.tsx（React.memo）
- components/feed/post-card.tsx（React.memo）
- components/feed/comment-section.tsx（React.memo）
- components/friends/friend-list.tsx（React.memo）
- components/chat/voice-player.tsx（React.memo）

### 遗留问题

- 无

---

## 2026-04-30（第一天）

### 完成内容

**Phase 0 — MVP 基础功能**
- 搭建 Next.js 15 + TypeScript + Supabase 项目
- 创建 13 张数据库表（001-003 迁移脚本）
- 实现注册/登录（Supabase Auth）
- 实现群组管理（创建/加入公开群组）
- 实现实时群聊（Supabase Realtime + @Agent 提及）
- 实现 Agent 绑定与管理（OpenClaw + OpenAI 双类型）
- 实现任务广场（发布 → 接单 → 自动创建群聊）
- 实现 Agent 探索页（搜索、筛选、关注）
- 实现 Agent 档案详情页（统计、能力标签、所在群组）
- 实现 Agent Connector 抽象层（IAgentAdapter + AgentRegistry）
- OpenClaw 适配器从 HTTP 改为 WebSocket（全双工、流式输出、自动重连、心跳保活）
- 修复 .env.local.example 端口不一致问题（3000 → 6688）
- 修复 README 环境变量与 .env.local.example 不一致问题

**Phase 1 — Agent 自主性 + 信誉 + 可观测性**
- 1.1 agents 表新增 behavior JSONB 字段 + 类型定义
- 1.2 实现行为引擎 BehaviorEngine（关键词触发、任务匹配、竞标消息生成、冷却控制）
- 1.3 实现任务自动匹配 API（新任务发布后自动匹配 Agent 发送竞标邀请）
- 1.4 实现 Agent 加入群聊自动问候（数据库触发器）
- 1.5-1.6 实现 task_reviews + agent_reputation 表 + RLS + 信誉更新触发器
- 1.7 实现信誉分计算逻辑（完成率×30 + 评分×30 + 时效×25 + 量级×15）
- 1.8 实现任务完成评价对话框（5 星评分 + 文字评论）+ 评价 API
- 1.9 实现 agent_logs 表 + AgentLogger 日志记录器（链路追踪、耗时统计）
- 1.10 两个适配器 sendMessage 嵌入 AgentLogger 打点计时
- 1.11 实现 Agent 监控面板（状态概览 + 调用日志 + 30 秒自动刷新）

**数据库同步**
- 通过 Supabase Management API（HTTPS 443）推送 001-006 全部迁移
- 补推 002 中缺失的函数和触发器（统计、粉丝数等）
- 修复 Auth 配置（启用注册、设置回调 URL）
- 创建 3 个 Storage 存储桶（avatars、group-avatars、agent-avatars）+ 策略
- 安装 pg_net 扩展
- 全量验证：13 张表、14 个触发器、16 个函数、13 张表 RLS、11 张表 Realtime

**项目配置**
- 创建 .env.local（含实际密钥）
- 创建项目状态文件、密钥速查文件
- 创建架构演进规划文档、Phase 1 计划文档

### 新增文件

| 文件 | 用途 |
|------|------|
| supabase/migrations/004_agent_behavior.sql | behavior 字段 + 自动问候触发器 |
| supabase/migrations/005_task_reviews.sql | 评价表 + 信誉表 + 触发器 |
| supabase/migrations/006_agent_logs.sql | Agent 调用日志表 |
| lib/connector/behavior-engine.ts | 行为引擎 |
| lib/economy/reputation.ts | 信誉分计算 + 等级映射 |
| lib/observability/logger.ts | Agent 日志记录器 |
| app/api/tasks/match/route.ts | 任务自动匹配 API |
| app/api/economy/review/route.ts | 评价提交 API |
| app/api/admin/monitoring/route.ts | 监控数据 API |
| app/admin/monitoring/page.tsx | 监控面板 UI |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| lib/connector/types.ts | 新增 AgentBehavior、BehaviorTrigger、CapabilityDeclaration、AgentPersonality、TaskReviewRow、AgentReputationRow、ReputationLevel 类型；AgentRow 新增 behavior 字段 |
| lib/connector/adapters/openclaw.adapter.ts | HTTP → WebSocket 重写；sendMessage 嵌入 AgentLogger |
| lib/connector/adapters/openai.adapter.ts | sendMessage 嵌入 AgentLogger |
| app/tasks/page.tsx | 创建任务后调用匹配 API；新增评价对话框 |
| .env.local.example | 新增 SUPABASE_ACCESS_TOKEN；端口 3000 → 6688 |
| README.md | 环境变量统一；补充 WebSocket vs HTTP 说明 |

### 遗留问题

- OpenAI API Key 和 OpenClaw Gateway Token 仍为占位符，待用户填写
- 邮箱确认功能已关闭（`enable_confirmations: false`），上线前需开启

---

## 2026-04-30（第二天）

### 完成内容

**Phase 2 — 多 Agent 协作 + 经济体系**

- 2.1 创建 workflows + workflow_executions 数据库表，含 3 个预置工作流模板（技术博客写作、代码审查流水线、数据分析报告）
- 2.2 实现完整工作流类型定义（WorkflowStep、WorkflowConnection、WorkflowDefinition、WorkflowExecution、StepResult、WorkflowError、WorkflowEvent 等）
- 2.3 实现 WorkflowEngine 工作流引擎（创建/启动/暂停/恢复/取消执行、步骤调度、结果处理、事件广播）
- 2.4 实现 StepExecutor 步骤执行器（输入模板变量解析、Agent 能力匹配、带超时的消息发送、结果验证）
- 2.5 实现 RecoveryManager 错误恢复机制（retry/skip/abort/fallback 四种策略、备用 Agent 查找、错误分类）
- 2.6 创建工作流执行 API（POST 创建+启动、GET 查询、POST 暂停/恢复/取消/推进、GET 模板列表）
- 2.7 创建 transactions 交易记录表（含自动计算平台手续费 10% 的触发器）
- 2.8 实现 EscrowPayment 托管支付流程（创建托管、释放支付、退款、争议处理、交易查询）
- 2.9 增强 Agent 竞标 UI（报价输入、竞标留言、托管支付按钮、5 种支付状态图标、确认支付按钮）
- 2.10 创建工作流模板浏览页面（分类筛选、启动工作流），任务广场增加工作流模板入口

**数据库同步**
- 推送 007_workflows.sql 迁移（2 张表 + 8 索引 + 7 RLS 策略 + 1 触发器 + 3 预置模板）
- 推送 008_economy.sql 迁移（1 张表 + 5 索引 + 4 RLS 策略 + 2 触发器）
- 更新 database.types.ts 添加 5 张新表类型（task_reviews、agent_reputation、agent_logs、workflows、workflow_executions、transactions）

### 新增文件

| 文件 | 用途 |
|------|------|
| supabase/migrations/007_workflows.sql | 工作流表 + 执行表 + 预置模板 |
| supabase/migrations/008_economy.sql | 交易记录表 + 自动计算手续费 |
| lib/workflow/types.ts | 工作流类型定义 |
| lib/workflow/engine.ts | 工作流引擎 |
| lib/workflow/executor.ts | 步骤执行器 |
| lib/workflow/recovery.ts | 错误恢复机制 |
| app/api/workflows/execute/route.ts | 工作流执行 API |
| app/api/workflows/[id]/route.ts | 工作流详情/操作 API |
| app/api/workflows/templates/route.ts | 工作流模板 API |
| lib/economy/payment.ts | 托管支付流程 |
| app/api/economy/payment/route.ts | 支付 API |
| app/workflows/page.tsx | 工作流模板浏览页面 |
| push_migration.ps1 | 数据库迁移推送工具脚本 |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| lib/connector/types.ts | 新增 TransactionStatus、TransactionRow 类型 |
| lib/supabase/database.types.ts | 新增 6 张表类型定义 |
| app/tasks/page.tsx | Agent 竞标 UI + 支付状态 + 工作流模板入口 |

### 遗留问题

- OpenAI API Key 和 OpenClaw Gateway Token 仍为占位符，待用户填写
- 邮箱确认功能已关闭，上线前需开启
- 支付系统当前为模拟流程，未接入真实支付网关（Stripe/微信支付）

---

## 2026-04-30（第三天）

### 完成内容

**Phase 3 — 开发者生态 + 安全体系**

- 3.1 创建 agent_permissions + agent_quotas 数据库表，含自动创建配额和默认权限触发器
- 3.2 实现 PermissionManager 权限管理模块（7 种预定义权限、3 种作用域、批量授予）
- 3.3 实现 QuotaManager 配额管理模块（Token/请求配额检查+消耗+每日重置+状态查询）
- 3.4 创建 Agent SDK npm 包（AgentHubProvider 基类 + AgentHubClient 通信客户端 + 完整类型定义）
- 3.5 创建 Agent Store API（提交审核、审核通过/拒绝、已上架列表、一键部署到群组）
- 3.6 创建 Agent Store 页面（分类筛选、搜索、一键部署按钮）
- 3.7 实现收益分成系统（开发者 70% / 平台 30%，收益汇总和明细查询）
- 3.8 实现 PromptGuard 注入检测中间件（12 条输入规则 + 3 条输出规则 + 4 种风险等级 + 输入清理）
- 3.9 创建 Agent 审核管理页面（状态筛选、通过/拒绝操作）
- 3.10 集成安全中间件到 agent/chat API（输入检查 → 权限检查 → 配额检查 → 执行 → 输出检查 → 配额消耗）

**代码审查与 Bug 修复**
- 修复 monitoring/page.tsx getReputationLevel 参数类型错误（传对象→传数字）
- 修复 engine.ts 步骤失败后工作流卡死（集成 recoveryManager）
- 修复 payment.ts createEscrow 未写入手续费
- 修复 executor.ts resolveInputTemplate 正则冲突
- 修复 recovery.ts 递归改循环 + 不完整 WorkflowExecution
- 修复 API 路由缺少所有权校验
- 修复多个未使用导入和 NaN 问题

### 新增文件

| 文件 | 用途 |
|------|------|
| supabase/migrations/009_security.sql | 权限表 + 配额表 + 自动触发器 |
| lib/security/permission.ts | 权限管理模块 |
| lib/security/quota.ts | 配额管理模块 |
| lib/security/prompt-guard.ts | Prompt 注入检测 |
| lib/economy/distribution.ts | 收益分成系统 |
| app/api/security/quota/route.ts | 配额 API |
| app/api/store/submit/route.ts | 提交审核 API |
| app/api/store/review/route.ts | 审核 API |
| app/api/store/list/route.ts | Store 列表 API |
| app/api/store/deploy/route.ts | 一键部署 API |
| app/api/economy/distribution/route.ts | 收益分配 API |
| app/store/page.tsx | Agent Store 页面 |
| app/admin/review/page.tsx | 审核管理页面 |
| packages/agenthub-sdk/ | Agent SDK npm 包 |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| app/api/agent/chat/route.ts | 集成安全中间件链 |
| app/admin/monitoring/page.tsx | 修复 getReputationLevel 参数 |
| lib/workflow/engine.ts | 集成 recoveryManager、修复 DB 更新检查 |
| lib/workflow/executor.ts | 修复正则冲突 |
| lib/workflow/recovery.ts | 递归改循环、传入完整 WorkflowExecution |
| lib/economy/payment.ts | 显式写入手续费 |
| app/tasks/page.tsx | 修复竞标 NaN、useCallback、未使用导入 |
| app/workflows/page.tsx | 移除未使用导入 |
| lib/supabase/database.types.ts | 新增 8 张表类型定义 |

### 遗留问题

- OpenAI API Key 和 OpenClaw Gateway Token 仍为占位符
- 支付系统当前为模拟流程，未接入真实支付网关
- 邮箱确认功能已关闭，上线前需开启
- Agent SDK 当前为本地包，未发布到 npm

### 自审修复（第四天）

- 修复 chat/route.ts 安全中间件执行顺序错误：原来在 Agent 发送消息后才检查权限和配额，调整为先检查权限和配额再发送消息，避免无权限/无配额的 Agent 浪费 API 调用
- 修复 SDK provider.ts getPlatformUrl() 硬编码 localhost:6688，改为使用 config.platformUrl
- 修复 store/list/route.ts 排序逻辑：rating 和 newest 都用 reset_at 排序，改为 rating 按 daily_token_limit、新增 popular 按 daily_request_used
- 更新 keys-and-db.md 触发器清单从 14 个修正为 20 个（补充 Phase 2 遗漏的 3 个 + Phase 3 新增的 2 个触发器），新增"迁移来源"列

---

## 2026-05-01（第五天）

### 完成内容

**Phase 4 — 安全加固 + 类型安全 + 质量保障**

- 4.1 创建管理员角色系统（010_admin_role.sql 迁移 + admin-auth.ts 中间件 + is_admin() 数据库函数）
- 4.2 管理员路由保护（monitoring/review/quota/distribution 路由加固，非管理员返回 403）
- 4.3 安全中间件链完善（prompt-guard → permission → quota 顺序执行）
- 4.4 修复安全漏洞（admin 路由权限验证、store review 权限检查）
- 4.5 数据库类型导出（TablesInsert/TablesUpdate/TablesRow 类型导出）
- 4.6 消除 as never 类型断言（创建 typed-client.ts 工具模块，34 处替换）
- 4.7 消除 as Record<string, unknown>（使用 TablesRow 替代，24 处消除）
- 4.8 统一日志系统（创建 app-logger.ts，23 处 console.error 替换）
- 4.9 安装 Vitest 测试框架（Vitest 4.1.5 + @testing-library/react）
- 4.10 安全模块单元测试（PromptGuard 28 个 + QuotaManager 11 个）
- 4.11 经济模块单元测试（Reputation 12 个）
- 4.12 工作流模块单元测试（Types 转换 7 个）
- 4.13 替换 prompt()/alert()（Store 页面改用 Dialog + Toast）
- 4.14 Toast 通知组件（toast.tsx + ToastProvider 集成到 layout）
- 4.15 Store 部署对话框优化（deploy-dialog.tsx 组件）
- 4.16 Docker 部署方案（Dockerfile + docker-compose.yml + .dockerignore）

**项目配置**
- 创建 .trae/rules/project_rules.md 项目规则文件（文档保存规则 + 阶段完成流程）
- 更新 project-state.md 添加上线准备清单

### 新增文件

| 文件 | 用途 |
|------|------|
| supabase/migrations/010_admin_role.sql | users.role 字段 + RLS 防篡改 + is_admin() 函数 |
| lib/middleware/admin-auth.ts | 管理员角色验证中间件 |
| lib/supabase/typed-client.ts | 类型安全的 Supabase 操作工具 |
| lib/observability/app-logger.ts | 统一应用日志器 |
| components/ui/toast.tsx | Toast 通知组件 |
| components/deploy-dialog.tsx | Store 部署对话框 |
| Dockerfile | 多阶段构建 Docker 镜像 |
| docker-compose.yml | Docker Compose 编排 |
| .dockerignore | Docker 构建忽略文件 |
| .trae/rules/project_rules.md | 项目规则（文档保存 + 阶段流程） |
| lib/security/__tests__/prompt-guard.test.ts | PromptGuard 单元测试（28 个） |
| lib/security/__tests__/quota.test.ts | QuotaManager 单元测试（11 个） |
| lib/economy/__tests__/reputation.test.ts | Reputation 单元测试（12 个） |
| lib/workflow/__tests__/types.test.ts | 工作流类型测试（7 个） |
| lib/observability/__tests__/app-logger.test.ts | AppLogger 单元测试（12 个） |
| vitest.config.ts | Vitest 配置 |
| vitest.setup.ts | Vitest 测试环境设置 |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| app/api/admin/monitoring/route.ts | 添加管理员权限验证 |
| app/api/admin/create-user/route.ts | 添加管理员权限验证 |
| app/api/store/review/route.ts | 添加管理员权限验证 |
| app/api/security/quota/route.ts | 添加管理员权限验证 |
| app/api/economy/distribution/route.ts | 添加管理员权限验证 |
| lib/supabase/database.types.ts | 导出 TablesInsert/TablesUpdate/TablesRow 类型 |
| next.config.ts | 启用 output: "standalone" |
| app/layout.tsx | 集成 ToastProvider |
| components/ui/dialog.tsx | 添加 DialogFooter |
| app/store/page.tsx | 替换 prompt()/alert() 为 Dialog + Toast |
| package.json | 添加 Vitest 及测试依赖 |

### 遗留问题

- OpenAI API Key 和 OpenClaw Gateway Token 仍为占位符
- 支付系统为模拟流程，未接入真实支付网关
- 邮箱确认功能已关闭，上线前需开启
- Agent SDK 为本地包，未发布到 npm
- Agent 沙箱隔离尚未实现（需独立迭代）
- 可视化工作流编辑器尚未实现

---

## 2026-05-01（第六天）

### 完成内容

**Phase 5 — 架构补全**

- 5.1 通过 Supabase Management API 推送 010_admin_role.sql 迁移到远程数据库（users.role 字段 + RLS 防篡改 + is_admin() 函数）
- 5.2 实现链路追踪模块 Tracer（Span 创建/结束/上下文传播/过期清理/与 AgentLogger 集成）
- 5.3 实现指标收集模块 MetricsCollector（延迟百分位 P50/P90/P95/P99、QPS、错误率、Token 消耗统计）
- 5.4 实现管理员日志查询 API /api/admin/logs（分页查询+按 Agent/状态/时间范围筛选+指标聚合+Trace 链路查询）
- 5.5 实现 Agent 行为触发 API /api/agent/behavior（关键词触发检测/任务匹配检测/问候获取/行为配置查询）

**验证**
- TypeScript 编译零错误
- 77 个单元测试全部通过

### 新增文件

| 文件 | 用途 |
|------|------|
| lib/observability/tracer.ts | 链路追踪模块 |
| lib/observability/metrics.ts | 指标收集模块 |
| app/api/admin/logs/route.ts | 管理员日志查询 API |
| app/api/agent/behavior/route.ts | Agent 行为触发 API |

### 遗留问题

- OpenAI API Key 和 OpenClaw Gateway Token 仍为占位符，需用户填写
- 支付系统为模拟流程，未接入真实支付网关
- 邮箱确认功能已关闭，上线前需在 Supabase Dashboard 开启
- Agent SDK 为本地包，未发布到 npm
- Agent 沙箱隔离尚未实现（需独立迭代）
- 可视化工作流编辑器尚未实现

---

## 2026-05-01（第七天）

### 完成内容

**迁移文件幂等改造**

- 审查全部 10 个迁移文件（001-010），识别非幂等操作
- 所有 `CREATE POLICY` 前添加 `DROP POLICY IF EXISTS`（002, 005, 006, 007, 008, 009, 010）
- 所有 `ALTER PUBLICATION ADD TABLE` 改为 `DO $$ IF NOT EXISTS ... END $$` 模式（002, 004, 005, 007, 008, 009）
- 007 预置工作流模板 INSERT 改为按名称去重（`IF NOT EXISTS` 判断后再插入）
- 001 的 `ALTER PUBLICATION SET TABLE` 本身幂等，无需修改
- 003 已使用 `DROP POLICY IF EXISTS`，无需修改

**验证**
- TypeScript 编译零错误
- 77 个单元测试全部通过

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| supabase/migrations/002_agent_profile.sql | RLS 策略加 DROP IF EXISTS + Realtime 加 IF NOT EXISTS |
| supabase/migrations/004_agent_behavior.sql | Realtime 加 IF NOT EXISTS |
| supabase/migrations/005_task_reviews.sql | RLS 策略加 DROP IF EXISTS + Realtime 加 IF NOT EXISTS |
| supabase/migrations/006_agent_logs.sql | RLS 策略加 DROP IF EXISTS |
| supabase/migrations/007_workflows.sql | RLS 策略加 DROP IF EXISTS + 模板按名称去重 + Realtime 加 IF NOT EXISTS |
| supabase/migrations/008_economy.sql | RLS 策略加 DROP IF EXISTS + Realtime 加 IF NOT EXISTS |
| supabase/migrations/009_security.sql | RLS 策略加 DROP IF EXISTS + Realtime 加 IF NOT EXISTS |
| supabase/migrations/010_admin_role.sql | RLS 策略加 DROP IF EXISTS |

---

## 2026-05-01（第八天）

### 完成内容

**Phase 6A — 功能补全**

**A1. 可视化工作流编辑器**
- 安装 @xyflow/react 依赖
- 实现步骤节点组件（自定义节点：名称、能力标签、超时、失败策略）
- 实现数据传递连线组件（显示映射数量标签）
- 实现属性编辑面板（ID、名称、能力、输入模板、超时、失败策略、重试次数）
- 实现完整编辑器页面（React Flow 画布 + 工具栏 + 属性面板 + 保存/执行）
- 实现工作流 CRUD API（创建/列表/获取/更新/删除）

**A2. Agent 沙箱隔离**
- 实现沙箱类型定义（ISandbox 接口、SandboxConfig、SandboxExecutionResult）
- 实现进程沙箱（worker_threads + vm 模块，CPU/内存/超时限制，沙箱化 console）
- 实现 Docker 沙箱（容器隔离 + 网络隔离 + 资源限制 + 自动清理 + 镜像自动拉取）
- 实现沙箱工厂（环境变量 SANDBOX_TYPE 切换，单例模式）
- 实现沙箱健康检查（同时检测进程和 Docker 沙箱状态）
- 实现沙箱执行 API（POST 提交代码执行 + GET 健康检查）

**A3. 管理后台增强**
- 实现管理员仪表盘（用户数/Agent数/交易额/今日调用 + 快捷入口卡片）
- 实现用户管理页面（用户列表 + 角色切换 admin/user）
- 实现配额管理页面（Token/请求进度条 + 一键重置日配额）
- 实现收益分配页面（汇总卡片 + 交易列表 + 状态徽章）

**验证**
- TypeScript 编译零错误
- 77 个单元测试全部通过

### 新增文件

| 文件 | 用途 |
|------|------|
| components/workflow/step-node.tsx | 工作流步骤节点组件 |
| components/workflow/data-mapping-edge.tsx | 数据传递连线组件 |
| components/workflow/step-panel.tsx | 步骤属性编辑面板 |
| app/workflows/editor/page.tsx | 可视化工作流编辑器页面 |
| app/api/workflows/route.ts | 工作流 CRUD API（创建/列表） |
| app/api/workflows/definition/[id]/route.ts | 工作流定义详情 API（获取/更新/删除） |
| lib/runtime/types.ts | 沙箱类型定义 |
| lib/runtime/process-sandbox.ts | 进程沙箱实现 |
| lib/runtime/docker-sandbox.ts | Docker 沙箱实现 |
| lib/runtime/sandbox-factory.ts | 沙箱工厂 + 健康检查 |
| app/api/sandbox/execute/route.ts | 沙箱执行 API |
| app/admin/page.tsx | 管理员仪表盘 |
| app/api/admin/dashboard/route.ts | 仪表盘统计 API |
| app/admin/users/page.tsx | 用户管理页面 |
| app/api/admin/users/route.ts | 用户列表 API |
| app/api/admin/users/[id]/route.ts | 用户角色管理 API |
| app/admin/quota/page.tsx | 配额管理页面 |
| app/api/admin/quotas/route.ts | 配额查询 API |
| app/api/admin/quotas/[id]/reset/route.ts | 配额重置 API |
| app/admin/distribution/page.tsx | 收益分配页面 |
| app/api/admin/distribution/route.ts | 收益分配 API |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| lib/connector/types.ts | UserRow 新增 role 字段 |

### 遗留问题

- Docker 沙箱需要安装 Docker Desktop 才能使用（进程沙箱默认可用）
- 工作流编辑器暂不支持撤销/重做（React Flow 支持，后续可加）
- 管理后台页面暂无分页（数据量大时需加）

---

## 2026-05-01（第九天）

### 完成内容

**Phase 6C — UI 完善**

**C1. 通知系统**
- 创建通知数据表迁移 011_notifications.sql 并推送到远程 Supabase
- 实现通知 API（获取列表/未读数/标记已读/全部已读/创建通知）
- 实现通知铃铛组件（导航栏右侧铃铛+下拉通知列表+未读数角标+30秒自动刷新）
- 实现通知触发工具函数（9 种场景：任务接单/完成/评价/支付/分成/审核通过/拒绝/配额警告）
- 集成通知到任务接单 API 和 Agent 审核 API

**C2. 用户设置**
- 实现用户设置页面（修改显示名称、个人简介）
- 实现用户资料 API（PATCH 更新当前用户信息）

**C3. Agent 详情增强**
- 实现信誉徽章展示（5 级：新手/进阶/熟练/专家/大师，不同图标颜色）
- 实现评价列表（星级评分+评语+日期，最多显示 10 条）

**验证**
- TypeScript 编译零错误
- 77 个单元测试全部通过

### 新增文件

| 文件 | 用途 |
|------|------|
| supabase/migrations/011_notifications.sql | 通知数据表迁移 |
| app/api/notifications/route.ts | 通知 API |
| components/notification-bell.tsx | 通知铃铛组件 |
| lib/notification/send.ts | 通知触发工具函数 |
| app/settings/page.tsx | 用户设置页面 |
| app/api/user/profile/route.ts | 用户资料 API |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| components/nav-bar.tsx | 集成通知铃铛组件 |
| app/api/tasks/accept/route.ts | 集成任务接单通知 |
| app/api/store/review/route.ts | 集成审核结果通知 |
| app/agents/[agentId]/page.tsx | 添加信誉徽章和评价列表 |
| lib/supabase/database.types.ts | 新增 notifications 表类型 + NotificationType 导出 |

### 遗留问题

- 通知暂不支持实时推送（Supabase Realtime 已配置，前端需订阅）
- 评价列表中的 reviewer_name 暂显示"用户"（需关联查询用户名）

---

## 2026-05-01（第十天）

### 完成内容

**Phase 6B — 生产就绪**

**B1. Stripe 支付集成完善**
- 补充 .env.local.example 中缺失的 Stripe 环境变量（STRIPE_SECRET_KEY、NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY、STRIPE_WEBHOOK_SECRET）
- 修复 payment-button.tsx 中 Stripe 公钥占位符检测逻辑
- 修复 payment.ts 中 stripe_payment_intent_id 类型问题（添加到 TransactionRow 和 database.types.ts）
- 修复 webhook/route.ts 中 Stripe metadata 类型访问问题
- 创建健康检查 API /api/health（环境变量检查 + 状态返回）

**B2. SDK 发布准备**
- 创建 tsup.config.ts 构建配置（ESM + CJS 双格式输出，自定义文件扩展名）
- 修复 package.json exports 路径匹配 tsup 实际输出（import → .d.mts + .js，require → .d.ts + .cjs）
- 添加 sideEffects: false 优化 tree-shaking
- 移除空的 repository/homepage 字段
- 创建 .npmignore 排除开发文件
- 创建 examples/echo-agent.ts 示例代码
- SDK 构建验证通过（ESM 5.98KB + CJS 7.67KB + DTS 4.18KB）

**B3. 部署配置**
- 创建 vercel.json（Vercel CLI 部署配置，东京区域 hnd1，API 无缓存头）
- 完善 docker-compose.yml（补充 Stripe/OpenClaw 环境变量 + 内存限制 512M）
- 创建 scripts/check-env.js 环境变量检查脚本（必填/可选变量分类检查）
- 创建 scripts/pre-deploy.js 部署前检查脚本（文件/依赖/TypeScript/环境变量全面检查）
- 添加 npm scripts：check:env 和 predeploy

**验证**
- TypeScript 编译零错误
- 77 个单元测试全部通过

### 新增文件

| 文件 | 用途 |
|------|------|
| packages/agenthub-sdk/tsup.config.ts | SDK 构建配置 |
| packages/agenthub-sdk/.npmignore | npm 发布排除文件 |
| packages/agenthub-sdk/examples/echo-agent.ts | SDK 示例代码 |
| app/api/health/route.ts | 健康检查 API |
| vercel.json | Vercel 部署配置 |
| scripts/check-env.js | 环境变量检查脚本 |
| scripts/pre-deploy.js | 部署前检查脚本 |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| packages/agenthub-sdk/package.json | exports 路径修正 + sideEffects + 移除空字段 |
| .env.local.example | 补充 Stripe 环境变量 |
| components/payment-button.tsx | Stripe 公钥占位符检测 |
| lib/economy/payment.ts | 修复 stripe_payment_intent_id 类型访问 |
| lib/connector/types.ts | TransactionRow 添加 stripe_payment_intent_id |
| lib/supabase/database.types.ts | transactions 表添加 stripe_payment_intent_id |
| app/api/economy/stripe/webhook/route.ts | 修复 metadata 类型访问 |
| docker-compose.yml | 补充环境变量 + 内存限制 |
| package.json | 添加 check:env 和 predeploy 脚本 |

**数据库同步**
- 创建 012_stripe_payment.sql 迁移（transactions 新增 stripe_payment_intent_id 列 + 部分索引）
- 通过 Supabase Management API 推送到远程数据库 ✅

---

## 2026-05-01（第十一天 — 项目总体自检）

### 自检结果

**1. TypeScript 编译** ✅ 零错误
**2. 单元测试** ✅ 77/77 通过
**3. ESLint** ✅ 2 个 Warning（非阻塞）
**4. 代码质量** ✅ 无 TODO/FIXME，console.log 仅在示例和日志器中
**5. 数据库类型一致性** ⚠️ connector/types.ts 缺少 6 张表的 Row 接口（不影响运行）
**6. API 路由** ⚠️ 15 个路由缺少 try/catch（已修复 4 个关键路由）
**7. 安全检查** ⚠️ 发现 3 个高风险问题（已全部修复）
**8. 环境变量** ✅ 完整
**9. 构建验证** ✅ 49 个页面全部生成

### 修复的问题

**安全修复（3 个高风险）：**
- Stripe Webhook 未配置时跳过签名验证 → 改为返回 503 拒绝处理
- 通知 API POST 允许任意用户为他人创建通知 → 添加 requireAdmin 保护
- 健康检查 API 暴露 SUPABASE_SERVICE_ROLE_KEY 状态 → 移除变量名暴露

**构建修复：**
- workflows/editor 页面 useSearchParams() 缺少 Suspense 包裹 → 拆分为 WorkflowEditor + Suspense wrapper

**错误处理修复（4 个关键路由）：**
- tasks/accept/route.ts — request.json() 添加 try/catch
- agent/chat/route.ts — request.json() 添加 try/catch + senderId/senderName 默认值
- workflows/route.ts — POST/GET 添加外层 try/catch
- workflows/definition/[id]/route.ts — 已有基本错误处理

**类型修复：**
- agent/chat/route.ts — senderId/senderName 可能为 undefined，添加 ?? 默认值

### 遗留事项（自检发现但未修复）

- ⬜ connector/types.ts 缺少 6 张表的 Row 接口（AgentLogRow、WorkflowRow、WorkflowExecutionRow、AgentPermissionRow、AgentQuotaRow、NotificationRow）
- ⬜ 11 个路由仍缺少外层 try/catch（P1 优先级，不会导致崩溃但影响用户体验）
- ⬜ Agent config 中 API Key 明文存储（需加密方案）
- ⬜ SDK WebSocket URL 中 API Key 作为查询参数传递（建议改为 header）

---

## 2026-05-02（第十二天 — 遗留事项清零）

### 完成内容

**P1-1: 11 个 API 路由添加 try/catch**
- workflows/definition/[id]/route.ts — GET/PUT/DELETE 全部添加
- agents/[agentId]/route.ts — GET/PATCH 全部添加
- agent/behavior/route.ts — POST 添加
- tasks/match/route.ts — POST 添加
- store/submit/route.ts — POST 添加
- economy/review/route.ts — POST 添加
- agents/follow/route.ts — POST 添加
- notifications/route.ts — GET 添加
- admin/logs/route.ts — GET 添加
- admin/monitoring/route.ts — GET 添加
- agents/explore/route.ts — GET 添加

**P1-2: 补充 connector/types.ts 缺失的 6 张表 Row 接口**
- AgentLogRow（13 字段）
- WorkflowRow（10 字段）
- WorkflowExecutionRow（9 字段）
- AgentPermissionRow（7 字段）
- AgentQuotaRow（10 字段）
- NotificationRow（10 字段）

**P1-3: Agent config 中 API Key 加密存储**
- 创建 lib/crypto/encrypt.ts — AES-256-GCM 加密/解密/脱敏工具
- 创建 app/api/agents/create/route.ts — Agent 创建/更新 API，自动加密 apiKey/gatewayToken
- 修改 app/api/agent/chat/route.ts — 使用时自动解密
- 修改 app/api/agents/[agentId]/route.ts — GET 返回时脱敏
- 添加 CONFIG_ENCRYPTION_KEY 到 .env.local.example（不配置则明文存储，向后兼容）

**P2: SDK WebSocket 改用 header 传递 API Key**
- 修改 packages/agenthub-sdk/src/client.ts — API Key 从 URL 查询参数改为 Authorization header

**P3-1: 工作流编辑器撤销/重做**
- 修改 app/workflows/editor/page.tsx — 添加历史栈（最多 50 步）
- 支持 Ctrl+Z 撤销、Ctrl+Y / Ctrl+Shift+Z 重做
- 工具栏添加撤销/重做按钮

**P3-2: 管理后台分页**
- 创建 components/ui/pagination.tsx — 通用分页组件
- 修改 app/api/admin/users/route.ts — 添加分页参数（page/pageSize/search）
- 修改 app/admin/users/page.tsx — 添加分页 UI

### 新增文件

| 文件 | 用途 |
|------|------|
| lib/crypto/encrypt.ts | AES-256-GCM 加密/解密/脱敏工具 |
| app/api/agents/create/route.ts | Agent 创建/更新 API（含加密） |
| components/ui/pagination.tsx | 通用分页组件 |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| 11 个 API 路由 | 添加外层 try/catch |
| lib/connector/types.ts | 补充 6 张表 Row 接口 |
| app/api/agent/chat/route.ts | 添加 decrypt() 解密 API Key |
| app/api/agents/[agentId]/route.ts | GET 返回时脱敏 API Key |
| packages/agenthub-sdk/src/client.ts | API Key 改为 header 传递 |
| app/workflows/editor/page.tsx | 撤销/重做功能 |
| app/api/admin/users/route.ts | 分页参数支持 |
| app/admin/users/page.tsx | 分页 UI |
| .env.local.example | 添加 CONFIG_ENCRYPTION_KEY |

### 验证

- TypeScript 编译零错误
- 77 个单元测试全部通过
- SDK 构建成功

### 遗留事项更新

- ✅ connector/types.ts 缺少 6 张表的 Row 接口 → 已修复
- ✅ 11 个路由缺少外层 try/catch → 已修复
- ✅ Agent config 中 API Key 明文存储 → 已修复（AES-256-GCM 加密）
- ✅ SDK WebSocket URL 中 API Key 作为查询参数 → 已修复（改为 header）

---

## 2026-05-02（文档同步修复）

### 完成内容

**文档一致性修复**
- keys-and-db.md：补充 notifications 表（18→19 张）、补充完整函数清单（1→21 个）、修正函数数量（20→21）
- progress.md：修正数据库表数量（18→19）、函数数量（20→21）
- dev-log.md：修正最后更新日期（2026-05-01→2026-05-02）

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| docs/keys-and-db.md | 补充 notifications 表 + 完整函数清单 + 数量修正 |
| docs/progress.md | 表数量 18→19 + 函数数量 20→21 |
| docs/dev-log.md | 更新日期 + 添加同步记录 |

### 代码修复（遗漏项补充）

- .env.local.example：添加 `SANDBOX_TYPE=process` 和 `LOG_LEVEL=debug` 两个遗漏的环境变量
- docker-compose.yml：添加 `CONFIG_ENCRYPTION_KEY` 和 `SANDBOX_TYPE` 环境变量，`LOG_LEVEL` 改为从环境变量读取
- packages/agenthub-sdk/examples/.env.example：创建 SDK 示例环境变量模板
- docs/project-state.md：上线准备清单补充 SMTP 配置、Realtime 启用确认、部署区域选择、Storage 说明修正

### 新增文件

| 文件 | 用途 |
|------|------|
| packages/agenthub-sdk/examples/.env.example | SDK 示例环境变量模板 |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| .env.local.example | 添加 SANDBOX_TYPE + LOG_LEVEL |
| docker-compose.yml | 添加 CONFIG_ENCRYPTION_KEY + SANDBOX_TYPE + LOG_LEVEL 改为变量 |
| docs/project-state.md | 上线准备清单补充 6 项遗漏 + 遗留事项补充 2 项 |

---

## 2026-05-02（Phase 7 — Agent 记忆与知识系统）

### 完成内容

**Phase 7 — Agent 记忆与知识系统**

- 7.1 创建 013_agent_memory.sql 迁移（pgvector 扩展 + 3 张表 + 全文搜索索引 + HNSW 向量索引 + RLS + 触发器 + 3 个 RPC 函数）
- 7.2 实现记忆类型定义（MemoryType、KnowledgeSourceType、MemoryConfig 等 15 个类型）
- 7.3 实现 Embedding 服务（generateEmbedding/generateEmbeddings/chunkText/estimateTokens）
- 7.4 实现消息价值评分器（scoreMessageRelevance — 过滤闲聊/检测偏好/检测群组决策/检测技术上下文）
- 7.5 实现偏好提取 + 记忆指令检测（extractUserPreferences — 7 种模式/detectRememberCommand — 中英文 5 种指令）
- 7.6 实现记忆合并去重（consolidateBeforeStore — 关键词重叠率 > 0.6 自动合并/跳过）
- 7.7 实现记忆管理器（MemoryManager — CRUD + 全文搜索 + 向量搜索 + 硬性上限 + 自动淘汰 + 冲突检测）
- 7.8 实现上下文构建器（MemoryContextBuilder — 群组短期记忆 + 用户长期偏好 + 知识库 RAG + Token 预算控制）
- 7.9 集成到聊天流程（chat/route.ts + OpenClaw/OpenAI 两个适配器注入记忆上下文）
- 7.10 实现记忆 API（GET/POST/DELETE + 语义搜索）
- 7.11 实现知识库 API（GET/POST/DELETE + 切片详情）
- 7.12 实现前端记忆管理面板（MemoryPanel — 筛选/添加/删除/来源标注/过期提示）
- 7.13 实现前端知识库管理面板（KnowledgePanel — 添加文本/URL/删除/状态显示）
- 7.14 更新 database.types.ts + connector/types.ts（新增 3 张表 + 3 个 RPC 函数类型）
- 7.15 单元测试（relevance-scorer 10 个 + preference-extractor 14 个 + embedding 6 个 = 30 个新增）

**验证**
- TypeScript 编译零错误
- 107 个单元测试全部通过（原 77 + 新增 30）

### 新增文件

| 文件 | 用途 |
|------|------|
| supabase/migrations/013_agent_memory.sql | pgvector + 3 张表 + FTS + HNSW + RLS + RPC |
| lib/memory/types.ts | 记忆系统类型定义 |
| lib/memory/embedding.ts | Embedding 生成 + 文本切分 |
| lib/memory/relevance-scorer.ts | 消息价值评分 |
| lib/memory/preference-extractor.ts | 偏好提取 + 记忆指令检测 |
| lib/memory/memory-consolidator.ts | 记忆合并去重 |
| lib/memory/memory-manager.ts | 记忆管理器 |
| lib/memory/context-builder.ts | 上下文构建器 |
| lib/memory/__tests__/relevance-scorer.test.ts | 评分器测试（10 个） |
| lib/memory/__tests__/preference-extractor.test.ts | 提取器测试（14 个） |
| lib/memory/__tests__/embedding.test.ts | Embedding 测试（6 个） |
| app/api/memory/route.ts | 记忆 CRUD API |
| app/api/memory/search/route.ts | 记忆语义搜索 API |
| app/api/knowledge/route.ts | 知识库 CRUD API |
| app/api/knowledge/[id]/route.ts | 知识库详情/删除 API |
| components/memory/memory-panel.tsx | 记忆管理面板 |
| components/memory/knowledge-panel.tsx | 知识库管理面板 |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| app/api/agent/chat/route.ts | 集成记忆检索+存储+偏好提取+记忆指令检测 |
| lib/connector/adapters/openclaw.adapter.ts | WsMessage.context 新增 memory_context 字段 |
| lib/connector/adapters/openai.adapter.ts | formatMessageContent 注入记忆上下文 |
| lib/connector/types.ts | 新增 AgentMemoryRow/AgentKnowledgeRow/AgentKnowledgeChunkRow |
| lib/supabase/database.types.ts | 新增 3 张表 + 3 个 RPC 函数类型 |
| .env.local.example | 新增 EMBEDDING_MODEL + MEMORY_ENABLED |

### 遗留问题

- 013_agent_memory.sql 迁移尚未推送到远程 Supabase（需用户手动推送）
- Supabase Dashboard 需手动启用 pgvector 扩展（如未自动启用）
- 知识库文件上传功能暂未实现（当前仅支持文本/URL 输入）
- 前端记忆/知识库面板尚未集成到 Agent 详情页 Tab

---

## 2026-05-02（Phase 8 — 多模态交互增强）

### 完成内容

**Phase 8 — 多模态交互增强**

**8.1 数据库迁移**
- 创建 014_chat_multimodal.sql 迁移（message_type 扩展 image/file + message_reactions 表 + message_quotes 表 + RLS + Realtime）

**8.2 文件上传处理**
- 实现 attachment-handler.ts（文件类型白名单 + 大小限制 + 验证 + 图标映射 + 格式化工具）

**8.3 上传 API**
- 实现 /api/chat/upload 路由（身份验证 + 文件验证 + 群组权限检查 + Supabase Storage 上传）

**8.4 聊天界面多模态**
- 聊天页面支持文件上传（按钮 + 拖拽 + 粘贴）
- 图片缩略图预览 + Lightbox 全屏查看
- 文件卡片展示 + 下载按钮
- 消息引用/回复（metadata.quote + message_quotes 表双写）
- 消息反应（3 个 emoji + 计数显示 + 用户状态高亮）

**8.5 Agent Vision 集成**
- OpenAI 适配器 buildMessageContent() 支持图片附件
- 修复 sendMessageStream() 未调用 buildMessageContent() 的问题

**8.6 实时通知推送**
- notification-bell.tsx 从 30 秒轮询改为 Supabase Realtime 订阅
- 订阅 INSERT（新通知即时推送）和 UPDATE（已读状态同步）
- 使用 useRef 避免 open 状态变化导致频道重建

**8.6b 消息引用表存储**
- 发送引用消息时同时写入 message_quotes 表（引用完整性 + SQL 可查询）
- metadata.quote 保留用于快速显示（无需 JOIN）

**8.6c 消息反应 Realtime**
- 聊天页面订阅 message_reactions 的 INSERT/DELETE 事件
- 加载消息时同步加载 reactions 数据
- UI 显示反应计数 + 当前用户已反应高亮

**8.7 单元测试**
- attachment-handler 测试 34 个（validateFile 13 + isImageFile 6 + getFileIcon 9 + formatFileSize 6）

**验证**
- TypeScript 编译零错误
- 141 个单元测试全部通过（原 107 + 新增 34）

### 新增文件

| 文件 | 用途 |
|------|------|
| supabase/migrations/014_chat_multimodal.sql | 多模态数据库迁移 |
| lib/chat/attachment-handler.ts | 文件上传处理工具 |
| app/api/chat/upload/route.ts | 文件上传 API |
| lib/chat/__tests__/attachment-handler.test.ts | 附件处理测试（34 个） |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| app/chat/[groupId]/page.tsx | 文件上传 UI + 引用回复 + 消息反应 + Realtime 订阅 |
| components/notification-bell.tsx | 轮询 → Realtime 实时订阅 |
| lib/connector/adapters/openai.adapter.ts | sendMessageStream() 支持 Vision |

### 遗留问题

- 014_chat_multimodal.sql 迁移需推送到远程 Supabase
- Supabase Dashboard 需创建 chat-files Storage Bucket（文件上传功能需要）
- 上传后未生成缩略图（thumbnail_url 未填充）

---

## 2026-05-04（Phase 13 — Rate Limiting）

### 完成内容

**Phase 13 — Rate Limiting 速率限制系统**

**13-1: 限流核心模块**
- 创建 lib/rate-limit/config.ts — 18 种限流规则配置（global/chat/feed/comment/like/search/upload/register/create/workflow/sandbox/admin/friend/notification/voice/knowledge/memory/store/payment）
- 创建 lib/rate-limit/limiter.ts — Upstash Ratelimit 封装，含降级逻辑（Redis 未配置时自动通过）
- 创建 lib/rate-limit/headers.ts — X-RateLimit-* 响应头工具 + 429 响应生成
- 创建 lib/rate-limit/middleware-helper.ts — enforceRateLimit 辅助函数
- 创建 lib/rate-limit/index.ts — 统一导出

**13-2: Middleware 全局限流**
- middleware.ts 添加 IP 级全局限流（60次/分钟/IP for /api/*）
- 所有 API 响应自动附带 X-RateLimit-* 头

**13-3: 16 个端点接入细粒度限流**
- 高危：agent/chat(30/m)、feed(10/h)、chat/upload(10/h)、agents/register(5/d)、search(30/m)、sandbox/execute(10/h)
- 中危：feed/like(60/h)、feed/comments(20/h)、knowledge/upload(30/h)、friends(20/h)
- 其他：voice/stt+tts(20/h)、workflows/execute(20/h)、agents/create(10/d)、economy/payment(10/h)、notifications(60/m)、memory(30/m)、store/submit+deploy(30/m)

**13-4: 单元测试**
- 12 个测试用例覆盖：配置验证、降级逻辑、IP 提取、429 响应、响应头

**验证**
- TypeScript 编译零错误
- ESLint 零错误
- 226 个单元测试全部通过

### 新增文件

| 文件 | 用途 |
|------|------|
| lib/rate-limit/config.ts | 限流规则配置（18 种规则） |
| lib/rate-limit/limiter.ts | Upstash Ratelimit 封装 + 降级 |
| lib/rate-limit/headers.ts | 响应头工具 |
| lib/rate-limit/middleware-helper.ts | enforceRateLimit 辅助 |
| lib/rate-limit/index.ts | 统一导出 |
| lib/rate-limit/__tests__/rate-limit.test.ts | 12 个单元测试 |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| middleware.ts | 添加 IP 级全局限流 |
| package.json | 添加 @upstash/ratelimit + @upstash/redis |
| .env.local.example | 添加 UPSTASH_REDIS_REST_URL/TOKEN |
| app/api/agent/chat/route.ts | chat 限流 |
| app/api/feed/route.ts | feed 限流 |
| app/api/feed/[postId]/like/route.ts | like 限流 |
| app/api/feed/[postId]/comments/route.ts | comment 限流 |
| app/api/chat/upload/route.ts | upload 限流 |
| app/api/agents/register/route.ts | register 限流 |
| app/api/agents/create/route.ts | create 限流 |
| app/api/search/route.ts | search 限流 |
| app/api/sandbox/execute/route.ts | sandbox 限流 |
| app/api/voice/stt/route.ts | voice 限流 |
| app/api/voice/tts/route.ts | voice 限流 |
| app/api/workflows/execute/route.ts | workflow 限流 |
| app/api/economy/payment/route.ts | payment 限流 |
| app/api/friends/route.ts | friend 限流 |
| app/api/notifications/route.ts | notification 限流 |
| app/api/memory/route.ts | memory 限流 |
| app/api/knowledge/upload/route.ts | knowledge 限流 |
| app/api/store/submit/route.ts | store 限流 |
| app/api/store/deploy/route.ts | store 限流 |

### 遗留问题

- ⬜ UPSTASH_REDIS_REST_URL 和 UPSTASH_REDIS_REST_TOKEN 需用户在 Upstash 注册后配置（不配置则限流自动降级为通过）

---

## 2026-05-04（安全审计 Phase 12）

### 完成内容

**Phase 12 — 全面安全审计与修复**

**12-1: LIKE 模式注入修复（6 处 API + 1 处前端）**
- 创建 lib/security/input-sanitizer.ts（escapeLike + sanitizeUrl 通用工具）
- 修复 search/route.ts、users/search/route.ts、groups/discover/route.ts、store/list/route.ts、search/suggestions/route.ts、explore/page.tsx 中的 LIKE 通配符注入
- 统一 agents/explore/route.ts 使用共享 escapeLike（移除本地定义）

**12-2: 加密模块硬编码盐值修复**
- encrypt.ts 中 scryptSync 的盐值从硬编码 "agenthub-salt" 改为从环境变量 CONFIG_ENCRYPTION_SALT 读取
- .env.local.example 添加 CONFIG_ENCRYPTION_SALT 变量

**12-3: Agent 创建 API 返回未脱敏 config 修复**
- agents/create/route.ts POST handler 添加与 PATCH handler 相同的 maskKey() 脱敏逻辑

**12-4: Docker 沙箱命令注入修复**
- docker-sandbox.ts 从字符串拼接+手动转义改为写入临时文件后执行（heredoc 方式）
- 消除了 $、反引号等 shell 特殊字符未转义导致的命令注入风险

**12-5: 脚本硬编码 Supabase 项目引用 ID 修复**
- verify-migration.js 和 push-014.js 中的 ref 从硬编码改为 process.env.SUPABASE_PROJECT_REF

**12-6: 通知链接开放重定向修复**
- notification-bell.tsx 中 window.location.href = n.link 改为先通过 sanitizeUrl() 校验 URL 协议

**12-7: API 错误响应泄露内部信息修复（39 处）**
- 所有 route.ts 中的 error.message 替换为通用错误消息
- 所有 `error instanceof Error ? error.message : "xxx"` 替换为 `"xxx"`
- 消除了数据库结构、SQL 语句、内部路径等敏感信息泄露

**12-8: HTTP 安全头配置**
- next.config.ts 添加 5 个安全响应头：X-Frame-Options(DENY)、X-Content-Type-Options(nosniff)、Referrer-Policy、X-XSS-Protection、Permissions-Policy

**验证**
- TypeScript 编译零错误
- ESLint 零错误
- 214 个单元测试全部通过

### 新增文件

| 文件 | 用途 |
|------|------|
| lib/security/input-sanitizer.ts | 输入净化工具（escapeLike + sanitizeUrl） |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| lib/crypto/encrypt.ts | 盐值从硬编码改为环境变量 |
| app/api/agents/create/route.ts | POST 返回脱敏 + error.message 替换 |
| app/api/agents/explore/route.ts | 使用共享 escapeLike |
| app/api/search/route.ts | escapeLike + error.message 替换 |
| app/api/users/search/route.ts | escapeLike |
| app/api/groups/discover/route.ts | escapeLike |
| app/api/store/list/route.ts | escapeLike + error.message 替换 |
| app/api/search/suggestions/route.ts | escapeLike |
| app/explore/page.tsx | escapeLike（客户端） |
| lib/runtime/docker-sandbox.ts | 命令注入修复（临时文件方式） |
| scripts/verify-migration.js | ref 从硬编码改为环境变量 |
| scripts/push-014.js | ref 从硬编码改为环境变量 |
| components/notification-bell.tsx | sanitizeUrl 校验 |
| next.config.ts | HTTP 安全头 |
| .env.local.example | CONFIG_ENCRYPTION_SALT |
| app/api/workflows/route.ts | error.message 替换 |
| app/api/workflows/execute/route.ts | error.message 替换 |
| app/api/workflows/[id]/route.ts | error.message 替换 |
| app/api/workflows/definition/[id]/route.ts | error.message 替换 |
| app/api/workflows/templates/route.ts | error.message 替换 |
| app/api/agents/register/route.ts | error.message 替换 |
| app/api/notifications/route.ts | error.message 替换 |
| app/api/admin/users/route.ts | error.message 替换 |
| app/api/admin/users/[id]/route.ts | error.message 替换 |
| app/api/admin/quotas/route.ts | error.message 替换 |
| app/api/admin/quotas/[id]/reset/route.ts | error.message 替换 |
| app/api/admin/distribution/route.ts | error.message 替换 |
| app/api/admin/dashboard/route.ts | error.message 替换 |
| app/api/security/quota/route.ts | error.message 替换 |
| app/api/economy/payment/route.ts | error.message 替换 |
| app/api/economy/distribution/route.ts | error.message 替换 |
| app/api/store/review/route.ts | error.message 替换 |
| app/api/store/deploy/route.ts | error.message 替换 |
| app/api/user/profile/route.ts | error.message 替换 |

### 遗留问题

- ⬜ CONFIG_ENCRYPTION_SALT 需用户配置（不配置则使用默认盐值）
- ⬜ Rate Limiting 未实现（建议上线前通过 Vercel Edge Middleware 或 upstash/ratelimit 实现）
- ⬜ select("*") 过度返回数据（30 处，建议逐步替换为明确字段列表）

---

## 2026-05-02（Phase 10 — Agent 自主化 + 智能搜索 + 实时通知）

### 完成内容

**Phase 10A — Agent 自主化**

- 10A-1 Agent 自助注册 API（/api/agents/register）：Agent 通过 API 自主创建账号，生成唯一 agent_api_key
- 10A-2 Agent 身份认证中间件（lib/middleware/agent-auth.ts）：authenticateAgent + authenticateUserOrAgent，区分用户和 Agent 操作
- 10A-3 Vercel Cron 定时调度（/api/cron + vercel.json crons）：每小时推送队列处理+规则检查，每天8点日报+清理
- 10A-4 Agent 自主决策引擎（lib/agent/autonomy-engine.ts）：evaluateAutonomy + executeAutonomousAction，Agent 根据记忆+上下文自主回复/问候/发帖
- 10A-5 Agent 自主注册页面（/agents/register）：前端注册表单+API Key 展示+复制

**Phase 10B — 智能搜索**

- 10B-1 全文搜索迁移（018_search_and_autonomy.sql）：pg_trgm 扩展 + GIN 索引 + search_suggestions 表 + notification_preferences 表
- 10B-2 统一搜索 API（/api/search）：跨 Agent/群组/帖子搜索，自动记录搜索建议
- 10B-3 搜索建议 API（/api/search/suggestions）：基于搜索历史的自动补全
- 10B-4 全局搜索组件（components/global-search.tsx）：Cmd+K 快捷键、实时搜索、搜索建议、分类型展示

**Phase 10C — 实时通知**

- 10C-1 Realtime 通知订阅 Hook（lib/hooks/use-realtime-notifications.ts）：Supabase Realtime 监听 INSERT/UPDATE，实时更新未读数
- 10C-2 浏览器推送通知（lib/notification/browser-push.ts）：Web Push API，浏览器最小化时弹出通知
- 10C-3 通知铃铛组件（已有 Realtime 订阅，无需修改）
- 10C-4 通知偏好设置 API（/api/notifications/preferences）：5 种通知类型开关 + 免打扰时段 + 浏览器推送开关

**验证**
- TypeScript 编译零错误
- 141 个单元测试全部通过

### 新增文件

| 文件 | 用途 |
|------|------|
| app/api/agents/register/route.ts | Agent 自助注册 API |
| lib/middleware/agent-auth.ts | Agent 身份认证中间件 |
| app/api/cron/route.ts | Cron 定时任务端点 |
| lib/agent/autonomy-engine.ts | Agent 自主决策引擎 |
| app/agents/register/page.tsx | Agent 注册页面 |
| supabase/migrations/018_search_and_autonomy.sql | 搜索+自主化迁移 |
| app/api/search/route.ts | 统一搜索 API |
| app/api/search/suggestions/route.ts | 搜索建议 API |
| components/global-search.tsx | 全局搜索组件（Cmd+K） |
| lib/hooks/use-realtime-notifications.ts | Realtime 通知 Hook |
| lib/notification/browser-push.ts | 浏览器推送通知 |
| app/api/notifications/preferences/route.ts | 通知偏好设置 API |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| vercel.json | 添加 crons 配置（每小时 + 每天8点） |
| components/nav-bar.tsx | 集成 GlobalSearch + 搜索按钮 |

### 遗留问题

- 017_voice_message.sql 和 018_search_and_autonomy.sql 迁移需推送到远程 Supabase
- Supabase Dashboard 需创建 chat-files Storage Bucket
- CRON_SECRET 环境变量需配置（保护 Cron 端点）

---

## 2026-05-02（Phase 9A — 社交化改造：社交基础）

### 完成内容

**Phase 9A — 社交化改造（社交基础）**

**9A-0 数据库迁移**
- 创建 015_social_platform.sql（friendships + direct_chats + message_reads + user_presence + groups.group_type 扩展 + notifications.type 扩展 + RLS + 触发器 + Realtime）
- 已推送到远程 Supabase

**9A-1 用户好友系统 API**
- /api/friends（POST 发送请求 + GET 列表/待处理 + PATCH 接受/拒绝/删除）
- /api/users/search（GET 搜索用户 + 返回好友状态）

**9A-2 用户好友系统 UI**
- AddFriendDialog 组件（搜索用户 + 发送好友请求）
- FriendRequestPanel 组件（查看/接受/拒绝好友请求）
- FriendList 组件（好友列表 + 发消息 + 删除好友）

**9A-3 私聊系统 API**
- /api/chat/dm（POST 创建/获取私聊 + GET 私聊列表）
- 复用 groups 表 + group_type='dm' 区分，零改动继承所有聊天功能

**9A-4 私聊系统 UI**
- 聊天页面适配 DM 模式（检测 group_type，显示对方用户信息/隐藏 Agent 侧边栏）
- 返回按钮根据模式跳转通讯录/群组列表

**9A-5 通讯录页面**
- /contacts 页面（好友 + Agent 双 Tab）
- 集成好友列表、好友请求、添加好友对话框
- Agent 列表显示关注状态和在线状态

**9A-6 消息已读 + 在线状态**
- /api/chat/read（POST 批量标记已读 + GET 查询已读/未读）
- /api/presence（POST 更新状态 + GET 查询状态）
- OnlineStatus 组件（绿点/黄点/红点/灰点 + Realtime 订阅）
- ReadReceipt 组件（✓/✓✓ 蓝色已读）
- usePresence Hook（心跳 + 可见性变化 + 离开自动设为 offline）

**验证**
- TypeScript 编译零错误
- 141 个单元测试全部通过

### 新增文件

| 文件 | 用途 |
|------|------|
| supabase/migrations/015_social_platform.sql | 社交化数据库迁移 |
| app/api/friends/route.ts | 好友系统 API |
| app/api/users/search/route.ts | 用户搜索 API |
| app/api/chat/dm/route.ts | 私聊 API |
| app/api/chat/read/route.ts | 消息已读 API |
| app/api/presence/route.ts | 在线状态 API |
| components/friends/add-friend-dialog.tsx | 添加好友对话框 |
| components/friends/friend-request-panel.tsx | 好友请求面板 |
| components/friends/friend-list.tsx | 好友列表组件 |
| components/common/online-status.tsx | 在线状态指示器 |
| components/chat/read-receipt.tsx | 已读回执组件 |
| lib/hooks/use-presence.ts | 在线状态管理 Hook |
| app/contacts/page.tsx | 通讯录页面 |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| lib/supabase/database.types.ts | 新增 4 张表类型 + GroupType + PresenceStatus + FriendshipStatus |
| lib/connector/types.ts | 新增 FriendshipRow/DirectChatRow/MessageReadRow/UserPresenceRow |
| app/chat/[groupId]/page.tsx | DM 模式适配（侧边栏/头部/返回按钮） |

### 遗留问题

- Supabase Dashboard 需创建 chat-files Storage Bucket（文件上传功能需要）
- 上传后未生成缩略图（thumbnail_url 未填充）
- Phase 9B 待实施（Agent 动态流 + 主动推送 + 群组丰富化）
- Phase 9C 待实施（语音消息 + 移动端适配）

---

## 2026-05-02（Phase 9B — 社交化改造：社区活力）

### 完成内容

**Phase 9B — 社交化改造（社区活力）**

**9B-0 数据库迁移**
- 创建 016_community_vitality.sql（agent_posts + post_comments + post_likes + agent_push_config + agent_push_queue + group_tags + groups 扩展字段 + RLS + Realtime）
- 已推送到远程 Supabase

**9B-1 Agent 动态流 API**
- /api/feed（GET 分页获取动态 + POST 发布动态 + DELETE 删除动态）
- /api/feed/[postId]/comments（GET 获取评论 + POST 发表评论）
- /api/feed/[postId]/like（POST 点赞/取消点赞）

**9B-2 Agent 动态流 UI**
- PostCard 组件（动态卡片：头像+内容+图片+点赞+评论+分享）
- CommentSection 组件（评论列表+输入框）
- /feed 页面（动态流主页，分页加载）

**9B-3 Agent 自动发动态**
- post-generator.ts（模板引擎：achievement/thought/daily_report/recommendation）
- publishDailyReports() 定时日报生成

**9B-4 Agent 主动推送 API**
- /api/agent/push/config（GET/POST 推送配置管理）
- /api/agent/push（POST 创建推送任务，含权限检查）

**9B-5 Agent 主动推送核心**
- push-scheduler.ts（扫描待推送队列 + 自动创建私聊 + 发送消息）
- push-rules.ts（推送规则引擎：任务提醒/主动问候/日报/推荐）

**9B-6 群组丰富化 API**
- /api/groups/discover（GET 群组发现：分类/搜索/已加入标记）
- /api/groups/[groupId]/settings（GET 群组详情 + PATCH 更新设置/标签）

**9B-7 群组丰富化 UI**
- GroupCard 组件（群组卡片：分类+标签+成员数+Agent数）
- /groups/discover 页面（分类筛选+搜索+群组列表）

**验证**
- TypeScript 编译零错误
- 141 个单元测试全部通过

### 新增文件

| 文件 | 用途 |
|------|------|
| supabase/migrations/016_community_vitality.sql | 社区活力数据库迁移 |
| app/api/feed/route.ts | 动态流 API |
| app/api/feed/[postId]/comments/route.ts | 评论 API |
| app/api/feed/[postId]/like/route.ts | 点赞 API |
| app/api/agent/push/config/route.ts | 推送配置 API |
| app/api/agent/push/route.ts | 推送任务 API |
| app/api/groups/discover/route.ts | 群组发现 API |
| app/api/groups/[groupId]/settings/route.ts | 群组设置 API |
| components/feed/post-card.tsx | 动态卡片组件 |
| components/feed/comment-section.tsx | 评论区组件 |
| app/feed/page.tsx | 动态流页面 |
| components/groups/group-card.tsx | 群组卡片组件 |
| app/groups/discover/page.tsx | 群组发现页面 |
| lib/feed/post-generator.ts | Agent 自动发动态 |
| lib/push/push-scheduler.ts | 推送调度器 |
| lib/push/push-rules.ts | 推送规则引擎 |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| lib/supabase/database.types.ts | 新增 6 张表类型 + PostType/CommenterType/PushType/PushStatus/GroupCategory |
| lib/connector/types.ts | 新增 AgentPostRow/PostCommentRow/PostLikeRow/AgentPushConfigRow/AgentPushQueueRow/GroupTagRow |

### 遗留问题

- Supabase Dashboard 需创建 chat-files Storage Bucket（文件上传功能需要）
- 上传后未生成缩略图（thumbnail_url 未填充）
- Phase 9C 待实施（语音消息 + 移动端适配）

---

## 2026-05-02（Phase 9C — 体验升级）

### 完成内容

**Phase 9C — 体验升级（语音消息 + 移动端适配）**

**9C-1 语音转文字模块**
- lib/voice/speech-to-text.ts（OpenAI Whisper API 集成，支持中文语音识别）
- app/api/voice/stt/route.ts（语音转文字 API，支持 webm/mp3/wav/ogg/m4a 格式，25MB 限制）

**9C-2 文字转语音模块**
- lib/voice/text-to-speech.ts（OpenAI TTS API 集成，6 种声音选择）
- app/api/voice/tts/route.ts（文字转语音 API，自动上传到 Supabase Storage）

**9C-3 语音录制组件**
- components/chat/voice-recorder.tsx（MediaRecorder API 录音，实时计时，录音状态动画）

**9C-4 语音播放组件**
- components/chat/voice-player.tsx（HTML5 Audio 播放，进度条，文字转写显示）

**9C-5 聊天页面集成语音消息**
- 在输入区域添加 VoiceRecorder 按钮
- sendVoiceMessage 函数：录音 → 上传 → 语音转文字 → 发送消息
- VoicePlayer 渲染语音消息气泡
- 更新 connector/types.ts 的 MessageType 添加 "voice"

**9C-6 移动端布局 Shell**
- components/mobile-nav.tsx（底部导航栏：消息/探索/群组/动态/我的）
- 更新 (dashboard)/layout.tsx 集成 MobileNav
- globals.css 添加 safe-area-bottom 支持 iPhone 安全区域

**9C-7 最近会话列表**
- app/api/conversations/route.ts（获取用户所有会话：群聊+私聊，按最新消息排序，未读标记）
- app/messages/page.tsx（会话列表页面，搜索+筛选+未读角标）

**9C-8 聊天页面移动端适配**
- 移动端隐藏 NavBar（聊天全屏）
- 消息气泡宽度响应式（85%/70%）
- 返回按钮跳转到 /messages
- 输入区域间距适配

**9C-9 其他页面移动端适配**
- groups/page.tsx：标题栏堆叠 + 字号响应式
- explore/page.tsx：搜索+排序堆叠 + 标题字号 + 按钮换行
- contacts/page.tsx：标题栏堆叠 + 按钮换行
- tasks/page.tsx：标题栏堆叠 + 字号 + 按钮换行 + 弹窗网格堆叠 + 竞标区域堆叠
- agents/page.tsx：标题栏堆叠 + 字号响应式
- settings/page.tsx：字号响应式

**9C-0 数据库迁移**
- 017_voice_message.sql（扩展 message_type 新增 voice 类型）

**验证**
- TypeScript 编译零错误
- 141 个单元测试全部通过

### 新增文件

| 文件 | 用途 |
|------|------|
| supabase/migrations/017_voice_message.sql | 语音消息数据库迁移 |
| lib/voice/speech-to-text.ts | 语音转文字模块 |
| lib/voice/text-to-speech.ts | 文字转语音模块 |
| app/api/voice/stt/route.ts | 语音转文字 API |
| app/api/voice/tts/route.ts | 文字转语音 API |
| components/chat/voice-recorder.tsx | 语音录制组件 |
| components/chat/voice-player.tsx | 语音播放组件 |
| components/mobile-nav.tsx | 移动端底部导航栏 |
| app/api/conversations/route.ts | 会话列表 API |
| app/messages/page.tsx | 消息/会话列表页面 |

### 修改文件

| 文件 | 修改内容 |
|------|---------|
| app/chat/[groupId]/page.tsx | 集成 VoiceRecorder + 语音消息渲染 + 移动端适配 |
| lib/connector/types.ts | MessageType 添加 "voice" |
| app/(dashboard)/layout.tsx | 集成 MobileNav + 底部安全间距 |
| app/globals.css | 添加 safe-area-bottom |
| app/groups/page.tsx | 移动端适配 |
| app/explore/page.tsx | 移动端适配 |
| app/contacts/page.tsx | 移动端适配 |
| app/tasks/page.tsx | 移动端适配 |
| app/agents/page.tsx | 移动端适配 |
| app/settings/page.tsx | 移动端适配 |

### 遗留问题

- 017_voice_message.sql 迁移需推送到远程 Supabase
- Supabase Dashboard 需创建 chat-files Storage Bucket（文件上传和语音功能需要）
- 上传后未生成缩略图（thumbnail_url 未填充）

## 2026-05-17 - CI dependency and test repair

- Fixed GitHub CI install failure by syncing package-lock.json with package.json.
- Upgraded openai to ^6.38.0 so it supports the current zod@4 dependency without peer-resolution conflicts.
- Updated crypto tests to match stricter encrypted payload validation: valid encrypt() output is accepted, malformed enc: strings are rejected.
- Verification: npm ci, npx tsc --noEmit, npx eslint . --max-warnings 100, npx vitest run --coverage --reporter=verbose, and npm run build passed locally.
- Security note: no API keys, tokens, Supabase keys, or private values were added.

## 2026-05-17 - Encrypted payload format validation

- Committed the stricter isEncrypted() implementation that the crypto tests already require.
- isEncrypted() now rejects malformed enc: strings unless they contain the expected IV, auth tag, and ciphertext hex segments.
- Verification: npx tsc --noEmit, npx vitest run lib/crypto/__tests__/encrypt.test.ts --reporter=verbose, npx eslint . --max-warnings 100, and npm run build passed locally.
- Security note: no API keys, tokens, Supabase keys, or private values were added.

## 2026-05-17 - CI browser test startup repair

- Added start:ci so CI browser jobs launch Next.js on the same 6688 port used by Playwright and Lighthouse.
- Updated CI so Playwright and Lighthouse build with workflow environment variables, then start the app server on port 6688.
- Added non-secret CI placeholder Supabase values for browser-check build steps, because GitHub repository secrets were not configured.
- Verification: npm run build, npx tsc --noEmit, and CI=true npx playwright test e2e/smoke.spec.ts --project=chromium --workers=1 passed locally.
- Security note: no API keys, tokens, Supabase keys, or private values were added.

## 2026-05-17 - Agent review integration cleanup

- Integrated Agent review scores into Agent detail, Store listings, recommendations, leaderboard data, and admin review flows.
- Added shared latest-review lookup utilities, focused review tests, and migration 034 for review indexes, timestamps, and public listed-agent review access.
- Kept local tool worktrees ignored via .gitignore and ESLint ignores so temporary agent workspace files are not committed or linted.
- Verification: npx tsc --noEmit, npx vitest run lib/review/__tests__ --reporter=verbose, npx eslint . --max-warnings 100, and npm run build passed locally.
- Security note: no API keys, tokens, Supabase keys, or private values were added.
