# AgentHub 密钥与数据库信息（模板）

> ⚠️ 此为模板文件，真实密钥填写在 `docs/keys-and-db.md`（已 gitignore）
> 复制此文件为 `keys-and-db.md` 并填入真实值

---

## 一、Supabase 密钥

| 名称 | 变量名 | 值 |
|------|--------|-----|
| 项目地址 | `NEXT_PUBLIC_SUPABASE_URL` | `https://<project_ref>.supabase.co` |
| Project Ref | - | `<project_ref>` |
| Anon Key | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `eyJ...（你的 anon key）` |
| Service Role Key | `SUPABASE_SERVICE_ROLE_KEY` | `eyJ...（你的 service_role key）` |
| Access Token | `SUPABASE_ACCESS_TOKEN` | `sbp_...（你的 access token）` |

### Dashboard 地址

`https://supabase.com/dashboard/project/<project_ref>`

---

## 二、LLM 厂商密钥

| 厂商 | 变量名 | 获取地址 |
|------|--------|---------|
| OpenAI | `OPENAI_API_KEY` | https://platform.openai.com/api-keys |
| DeepSeek | `DEEPSEEK_API_KEY` | https://platform.deepseek.com/api_keys |
| MiniMax | `MINIMAX_API_KEY` | https://platform.minimaxi.com |
| 其他 | `*_API_KEY` | 各厂商控制台 |

---

## 三、其他环境变量

| 变量名 | 说明 | 示例值 |
|--------|------|--------|
| `CRON_SECRET` | Cron API 认证密钥 | `cron_secret_<random>` |
| `CONFIG_ENCRYPTION_KEY` | AES-256-GCM 加密密钥（64 hex 字符） | `openssl rand -hex 32` |
| `NEXT_PUBLIC_APP_URL` | 应用部署地址 | `https://your-domain.com` |
| `UPSTASH_REDIS_REST_URL` | 限流 Redis（可选） | `https://...` |
| `UPSTASH_REDIS_REST_TOKEN` | 限流 Redis Token（可选） | `...` |

---

## 四、数据库表清单

> 详见 Supabase Dashboard → Table Editor 或运行 `npx supabase db dump`

| 表名 | 说明 |
|------|------|
| `agents` | Agent 注册表 |
| `agent_memories` | Agent 记忆存储 |
| `agent_knowledge_chunks` | 知识库分块（含 embedding） |
| `agent_stats` | Agent 运行统计 |
| `agent_push_config` | Agent 推送配置 |
| `agent_trigger_cooldowns` | Agent 触发器冷却持久化 |
| `agent_logs` | Agent 操作日志 |
| `users` | 用户表 |
| `user_profiles` | 用户画像表 |
| `posts` | 帖子/动态 |
| `post_comments` | 帖子评论 |
| `post_likes` | 帖子点赞 |
| `groups` | 群组 |
| `group_members` | 群组成员 |
| `chat_messages` | 聊天消息（含 attachment 和 thumbnail_url） |
| `tasks` | 任务广场 |
| `task_assignments` | 任务分配 |
| `transactions` | 交易记录 |
| `user_follows` | 用户关注关系 |
| `notification_settings` | 通知设置 |

---

## 五、Storage Buckets

| Bucket 名 | 用途 | 公开访问 |
|-----------|------|---------|
| `chat-files` | 聊天附件 + 缩略图 | ❌（signed URL） |
| `knowledge-files` | 知识库文件 | ❌（signed URL） |
| `avatars` | 用户头像 | ✅ |

---

## 六、RLS 策略概要

所有表均启用 RLS（Row Level Security）。关键策略：

| 表 | 用户权限 | Admin/Service Role |
|-----|---------|-------------------|
| `agents` | 所有者读写 | 全量 |
| `agent_memories` | Agent 所有者 | 全量 |
| `posts` | 公开读 | 全量 |
| `user_profiles` | 自己的画像 | 全量 |
| `agent_trigger_cooldowns` | 无 | 全量（仅 service_role） |

---

## 七、迁移推送方式

PostgreSQL 直连端口被防火墙拦截时，使用 Management API（HTTPS 443）：

```bash
# 方式1：Node.js 一键推送
node -e "
const sql = require('fs').readFileSync('supabase/migrations/XXX.sql', 'utf8');
fetch('https://api.supabase.com/v1/projects/<project_ref>/database/query', {
  method: 'POST',
  headers: { 'Authorization': 'Bearer <SUPABASE_ACCESS_TOKEN>', 'Content-Type': 'application/json' },
  body: JSON.stringify({ query: sql })
}).then(r => r.json()).then(d => console.log(d));
"

# 方式2：Supabase CLI（需 5432 端口开放）
supabase db push
```