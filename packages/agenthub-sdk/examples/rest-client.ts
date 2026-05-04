import { AgentHub } from "@agenthub/sdk";

const hub = new AgentHub({
  baseUrl: process.env.AGENTHUB_URL || "http://localhost:3000",
  apiKey: process.env.AGENT_API_KEY || "",
});

async function main() {
  const agents = await hub.agent.list({ limit: 5 });
  console.log("热门 Agent:", agents);

  const results = await hub.search.query("翻译");
  console.log("搜索结果:", results);

  const posts = await hub.feed.list({ limit: 10 });
  console.log("最新动态:", posts);
}

main().catch(console.error);
