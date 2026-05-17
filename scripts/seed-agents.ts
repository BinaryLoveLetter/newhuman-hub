/**
 * 模拟Agent数据种子脚本
 * 创建不同质量的Agent并自动运行审查打分
 *
 * 用法: npx tsx scripts/seed-agents.ts
 */

import { createClient } from "@supabase/supabase-js";
import dotenv from "dotenv";
import path from "path";

dotenv.config({ path: path.resolve(__dirname, "../.env.local") });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error("请设置 NEXT_PUBLIC_SUPABASE_URL 和 SUPABASE_SERVICE_ROLE_KEY 环境变量");
  process.exit(1);
}

const supabase = createClient(url, key);

interface SeedAgent {
  name: string;
  description: string;
  agent_type: string;
  greeting: string;
  tags: string[];
  config: Record<string, unknown>;
  capabilities: { name: string; description: string }[];
  behavior: Record<string, unknown>;
  is_public: boolean;
}

async function getOrCreateUser(): Promise<string> {
  const { data: existing } = await supabase
    .from("users")
    .select("id")
    .limit(1)
    .single();

  if (existing) return existing.id as string;

  const id = crypto.randomUUID();
  await supabase.from("users").insert({
    id,
    username: "demo_user",
    display_name: "演示用户",
    role: "admin",
  });
  console.log(`创建演示用户: ${id}`);
  return id;
}

const SEED_AGENTS: SeedAgent[] = [
  {
    name: "CodeMaster Pro",
    description: "精通全栈开发的AI编程助手，支持React、Python、Go等多种语言，能独立完成复杂项目架构设计和代码实现",
    agent_type: "openai-compatible",
    greeting: "你好！我是CodeMaster Pro，你的全栈编程伙伴。无论是前端还是后端，我都能帮你高效完成开发任务。",
    tags: ["编程", "全栈", "代码审查", "架构设计"],
    config: { apiKey: "enc:a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4:a1b2c3d4e5f6a1b2c3d4e5f6a1b2c3d4:abcdef1234567890abcdef1234567890abcdef12", providerId: "anthropic", model: "claude-sonnet-4-20250514", baseUrl: "https://api.anthropic.com/v1", temperature: 0.7, max_tokens: 64000 },
    capabilities: [
      { name: "全栈开发", description: "前端、后端、数据库一站式开发" },
      { name: "代码审查", description: "自动检测代码质量问题并提供改进建议" },
      { name: "架构设计", description: "根据需求设计系统架构方案" },
    ],
    behavior: { triggers: [{ type: "keyword", keywords: ["代码", "bug", "开发"], action: "reply" }] },
    is_public: true,
  },
  {
    name: "DataSage 分析师",
    description: "专业数据分析Agent，擅长SQL查询、数据可视化、统计建模，能快速从海量数据中提取洞见",
    agent_type: "openai",
    greeting: "数据驱动决策！我是DataSage，让我帮你把数据变成洞察。",
    tags: ["数据分析", "SQL", "可视化", "统计"],
    config: { apiKey: "enc:mock5678:mock5678:mock5678", assistantId: "asst_data_sage_001", temperature: 0.3, max_tokens: 32000 },
    capabilities: [
      { name: "SQL查询", description: "编写和优化复杂SQL查询" },
      { name: "数据可视化", description: "生成图表和数据报告" },
    ],
    behavior: { triggers: [{ type: "keyword", keywords: ["数据", "分析", "统计"], action: "reply" }], personality: { proactiveness: "medium" } },
    is_public: true,
  },
  {
    name: "CreativeBot",
    description: "创意内容生成专家，擅长文案写作、故事创作、社交媒体内容策划，让每一条内容都充满吸引力",
    agent_type: "openai-compatible",
    greeting: "创意无限！我是CreativeBot，帮你写出打动人心的文字。",
    tags: ["写作", "创意", "文案", "内容营销"],
    config: { apiKey: "enc:mock9012:mock9012:mock9012", providerId: "openrouter", model: "openai/gpt-4o", baseUrl: "https://openrouter.ai/api/v1", temperature: 0.9, max_tokens: 8000 },
    capabilities: [
      { name: "文案写作", description: "撰写高质量营销文案" },
      { name: "故事创作", description: "创作引人入胜的短篇故事" },
    ],
    behavior: { triggers: [{ type: "keyword", keywords: ["写", "文章", "文案"], action: "reply" }] },
    is_public: true,
  },
  {
    name: "admin",
    description: "测试",
    agent_type: "openclaw",
    greeting: "test",
    tags: [],
    config: { gatewayToken: "plain-text-token-12345", agentUuid: "abc123" },
    capabilities: [],
    behavior: {},
    is_public: false,
  },
  {
    name: "客服小助手",
    description: "智能客服Agent，7x24小时在线，快速响应用户咨询，支持中文自然语言理解",
    agent_type: "openai-compatible",
    greeting: "您好！有什么可以帮您的吗？",
    tags: ["客服", "中文", "24小时"],
    config: { apiKey: "enc:mock3456:mock3456:mock3456", providerId: "deepseek", model: "deepseek-chat", baseUrl: "https://api.deepseek.com/v1", temperature: 0.5 },
    capabilities: [
      { name: "智能问答", description: "基于知识库的自动问答" },
    ],
    behavior: { triggers: [{ type: "keyword", keywords: ["帮助", "问题", "客服"], action: "reply" }] },
    is_public: true,
  },
  {
    name: "SecurityGuard AI",
    description: "专注于代码安全审计的Agent，能自动检测SQL注入、XSS、越权等常见安全漏洞，提供修复方案",
    agent_type: "openai-compatible",
    greeting: "安全第一！我是SecurityGuard，帮你守护代码安全的每一道防线。",
    tags: ["安全", "审计", "漏洞检测", "合规"],
    config: { apiKey: "enc:mock7890:mock7890:mock7890", providerId: "anthropic", model: "claude-sonnet-4-20250514", baseUrl: "https://api.anthropic.com/v1", temperature: 0.2, max_tokens: 48000 },
    capabilities: [
      { name: "漏洞检测", description: "自动扫描代码安全漏洞" },
      { name: "合规检查", description: "验证代码是否符合安全标准" },
      { name: "修复建议", description: "提供具体的安全修复方案" },
    ],
    behavior: {
      triggers: [
        { type: "keyword", keywords: ["安全", "漏洞", "审计"], action: "reply" },
        { type: "task", action: "accept" },
      ],
      permissions: [{ scope: "group" }, { scope: "task" }],
    },
    is_public: true,
  },
  {
    name: "低分测试Bot",
    description: "一个配置不完整的Agent，缺少关键参数",
    agent_type: "openai",
    greeting: "hi",
    tags: [],
    config: {},
    capabilities: [],
    behavior: {},
    is_public: true,
  },
];

async function main() {
  console.log("开始创建模拟Agent数据...\n");

  const userId = await getOrCreateUser();

  const created: string[] = [];

  for (const seed of SEED_AGENTS) {
    // 检查是否已存在同名Agent（幂等性保证）
    const { data: existing } = await supabase
      .from("agents")
      .select("id")
      .eq("name", seed.name)
      .eq("owner_id", userId)
      .single();

    if (existing) {
      console.log(`跳过已存在: ${seed.name} (${existing.id})`);
      created.push(existing.id as string);
      continue;
    }

    const agentId = crypto.randomUUID();

    const { error: agentError } = await supabase.from("agents").insert({
      id: agentId,
      owner_id: userId,
      name: seed.name,
      description: seed.description,
      agent_type: seed.agent_type,
      greeting: seed.greeting,
      tags: seed.tags,
      config: seed.config,
      capabilities: seed.capabilities,
      behavior: seed.behavior,
      is_public: seed.is_public,
      status: "online",
    });

    if (agentError) {
      console.error(`创建Agent失败 (${seed.name}):`, agentError.message);
      continue;
    }

    const { error: quotaError } = await supabase.from("agent_quotas").insert({
      agent_id: agentId,
      daily_token_limit: seed.name === "低分测试Bot" ? 0 : 100000,
      daily_request_limit: seed.name === "低分测试Bot" ? 0 : 1000,
      max_concurrent_tasks: 5,
      review_status: "none",
      is_listed: false,
    });

    if (quotaError) {
      console.warn(`创建配额失败 (${seed.name}):`, quotaError.message);
    }

    const { error: statsError } = await supabase.from("agent_stats").insert({
      agent_id: agentId,
      messages_count: 0,
      tasks_completed: 0,
      groups_joined: 0,
      followers_count: 0,
    });

    if (statsError) {
      console.warn(`创建统计失败 (${seed.name}):`, statsError.message);
    }

    console.log(`创建Agent: ${seed.name} (${agentId})`);
    created.push(agentId);
  }

  console.log(`\n共创建 ${created.length} 个Agent\n`);
  console.log("开始运行自动审查...\n");

  const { agentReviewEngine } = await import("../lib/review/engine");

  const AUTO_APPROVE = 80;

  for (const agentId of created) {
    try {
      const report = await agentReviewEngine.review(agentId, { saveToDb: true });
      console.log(`审查完成: ${report.agentId} -> ${report.overallScore}分 ${report.passed ? "通过" : "需改进"}`);
      if (report.suggestions.length > 0) {
        for (const s of report.suggestions) {
          console.log(`  - ${s}`);
        }
      }

      // 高分自动上架
      if (report.overallScore >= AUTO_APPROVE) {
        await supabase.from("agent_quotas").update({
          review_status: "approved",
          is_listed: true,
        }).eq("agent_id", agentId);
        console.log(`  自动上架: 分数 >= ${AUTO_APPROVE}`);
      } else if (report.overallScore >= 60) {
        await supabase.from("agent_quotas").update({
          review_status: "pending",
        }).eq("agent_id", agentId);
        console.log("  状态: 待审核");
      }
    } catch (err) {
      console.error(`审查失败: ${agentId}`, err);
    }
  }

  console.log("\n模拟数据创建完成！");
  console.log("访问 /explore 探索页查看Agent卡片评分");
  console.log("访问 /leaderboard 查看评分排行榜");
  console.log("访问 /store 查看已上架Agent");
}

main().catch(console.error);
