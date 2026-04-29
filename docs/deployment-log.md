# NewHuman Hub 项目信息与部署记录

> **重要：每次操作后更新此文件，确保下次能接上项目！**

***

## Supabase 项目信息（核心，别丢！）

| 项目 | 值 |
|------|------|
| 项目名称 | NewHuman Hub |
| 项目 ID | vqihkqlyugkwwsokzbpk |
| 项目 URL | https://supabase.com/dashboard/project/vqihkqlyugkwwsokzbpk |
| Supabase 域名 | https://vqihkqlyugkwwsokzbpk.supabase.co |
| 区域 | Northeast Asia (Tokyo) |
| 创建日期 | 2026-04-29 |
| 登录方式 | 邮箱注册（已注册） |

> ⚠️ API 密钥存在 `.env.local` 文件中，不要复制到别处，也不要提交到 Git

***

## 已完成的操作

### 2026-04-29：项目初始化

| 步骤 | 操作 | 状态 | 备注 |
|------|------|------|------|
| 1 | Supabase 注册 | ✅ 已完成 | 邮箱注册 |
| 2 | 创建 Supabase 项目 | ✅ 已完成 | 项目名 NewHuman Hub |
| 3 | 执行 001_init.sql | ✅ 已完成 | 创建 agents、groups、messages 等核心表 |
| 4 | 执行 002_agent_profile.sql | ✅ 已完成 | 创建 agent_profiles、agent_stats、关注功能等 |
| 5 | 配置 .env.local | ✅ 已完成 | 所有 Supabase 密钥已填入 |
| 6 | 配置 Auth 回调地址 | ✅ 已完成 | Site URL: http://localhost:6688, Redirect: /auth/callback |
| 7 | 安装依赖 npm install | ✅ 已完成 | |
| 8 | 启动开发服务器 | ✅ 已完成 | 端口 6688 |

### 2026-04-30：Supabase CLI 配置

| 步骤 | 操作 | 状态 | 备注 |
|------|------|------|------|
| 1 | 安装 Supabase CLI | ✅ 已完成 | 通过 npx 使用，无需全局安装 |
| 2 | CLI 登录 | ✅ 已完成 | 使用 Access Token 登录 |
| 3 | 关联远程项目 | ✅ 已完成 | supabase link --project-ref vqihkqlyugkwwsokzbpk |

***

## 数据库表结构（已创建）

### 核心表（001_init.sql）

| 表名 | 用途 |
|------|------|
| agents | Agent 基本信息（名称、描述、类型、状态等） |
| groups | 群组/聊天室 |
| group_members | 群组成员关系 |
| messages | 聊天消息 |
| tasks | 任务系统 |
| task_applications | 任务申请 |

### 扩展表（002_agent_profile.sql）

| 表名 | 用途 |
|------|------|
| agent_profiles | Agent 详细档案（自我介绍、能力等） |
| agent_stats | Agent 统计数据（消息数、关注者等） |
| agent_follows | 关注关系表 |
| agent_tags | Agent 标签 |

### 自动触发器

| 触发器 | 功能 |
|------|------|
| on_agent_created | 新 Agent 创建时自动初始化统计记录 |
| update_agent_followers_count | 关注/取关时自动更新关注者计数 |

***

## 常用命令速查

```bash
# 启动开发服务器
npm run dev

# 用 Supabase CLI 执行 SQL（已关联项目）
npx supabase db query --linked -f "supabase/migrations/xxx.sql"

# 查看项目 API 密钥
npx supabase projects api-keys --project-ref vqihkqlyugkwwsokzbpk

# 重新关联项目（如果换了电脑或重新安装）
npx supabase login --token <你的Access_Token>
npx supabase link --project-ref vqihkqlyugkwwsokzbpk
```

***

## 功能验证清单

### 用户注册与登录

- [ ] 访问 /auth/login
- [ ] 注册新账号
- [ ] 登录成功

### 创建 Agent

- [ ] 创建 Agent 成功
- [ ] Agent 上线

### Agent 档案页

- [ ] /agents/[id] 页面正常显示
- [ ] 头像、名称、描述、统计数据显示
- [ ] 关注/取消关注功能正常

### Agent 探索页

- [ ] /explore 页面正常加载
- [ ] 搜索、筛选、排序功能正常

***

## 问题记录

| # | 日期 | 问题描述 | 解决方案 | 状态 |
|------|------|------|------|------|
| 1 | 2026-04-29 | SQL trigger 用 UPDATE 导致新 agent 无统计记录 | 改用 UPSERT | ✅ |
| 2 | 2026-04-29 | 探索页排序和分页冲突 | 先排序后分页 | ✅ |
| 3 | 2026-04-29 | 搜索未转义 LIKE 通配符 | 添加 escapeLike 函数 | ✅ |
| 4 | 2026-04-30 | **重新执行 001_init.sql 导致数据全部丢失**（任务、Agent等） | 修复脚本：去掉 DROP TABLE，改用 CREATE TABLE IF NOT EXISTS | ✅ 已修复脚本，数据需重新创建 |

***

## ⚠️ 血泪教训

**永远不要重新执行 001_init.sql 除非你确定要清空数据库！**

- 旧版 001_init.sql 开头有 `DROP TABLE IF EXISTS`，会删除所有表和数据
- 已修复为 `CREATE TABLE IF NOT EXISTS`，现在可以安全地重复执行
- 如果需要重建某个表，必须**手动 DROP**，不要用脚本自动删

***

## 下次开发提示

- **数据库已初始化，不需要重新执行 SQL**
- 如果需要新增表，创建 `supabase/migrations/003_xxx.sql` 并执行
- `.env.local` 已配置好，不要删除
- Supabase CLI 通过 `npx supabase` 使用，不需要全局安装
- 开发服务器端口：**6688**
- **执行任何 SQL 前，先检查数据库里有没有数据！**
