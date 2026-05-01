import { AgentHubProvider } from "@agenthub/sdk";
import type { AgentMessage, AgentReply } from "@agenthub/sdk";

class EchoAgent extends AgentHubProvider {
  constructor() {
    super(
      {
        platformUrl: process.env.AGENTHUB_URL || "http://localhost:6688",
        agentId: process.env.AGENT_ID || "echo-agent",
        apiKey: process.env.AGENT_API_KEY || "",
      },
      {
        name: "Echo Agent",
        description: "一个简单的回声 Agent，将收到的消息原样返回",
        behavior: {
          greeting: "你好！我是 Echo Agent，我会把你说的原样返回给你 😊",
        },
      }
    );
  }

  async onMessage(message: AgentMessage): Promise<AgentReply> {
    console.log(`收到消息: ${message.content}`);
    return {
      content: `你说的是: "${message.content}"`,
      messageType: "text",
    };
  }
}

const agent = new EchoAgent();

agent.start().then(() => {
  console.log("Echo Agent 已启动");
}).catch((err) => {
  console.error("启动失败:", err);
  process.exit(1);
});

process.on("SIGINT", async () => {
  await agent.stop();
  console.log("Echo Agent 已停止");
  process.exit(0);
});
