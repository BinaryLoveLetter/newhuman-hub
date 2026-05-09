import OpenAI from "openai"
import {
  type IAgentAdapter,
  type AgentType,
  type AgentStatus,
  type AgentMessage,
  type AgentReply,
  type AgentCapability,
} from "../types"
import { AgentLogger } from "@/lib/observability/logger"

interface OpenAICompatibleConfig {
  baseUrl: string
  apiKey: string
  model: string
  agentId: string
  systemPrompt?: string
  maxTokens?: number
  temperature?: number
}

export class OpenAICompatibleAdapter implements IAgentAdapter {
  readonly agentType: AgentType = "openai-compatible"
  private _status: AgentStatus = "offline"
  private client: OpenAI
  private config: OpenAICompatibleAdapterConfig
  private conversationHistory: Map<string, OpenAIMessage[]> = new Map()

  constructor(config: OpenAICompatibleAdapterConfig) {
    this.config = config
    this.client = new OpenAI({
      apiKey: config.apiKey,
      baseURL: config.baseUrl,
    })
  }

  get agentId(): string {
    return this.config.agentId
  }

  get status(): AgentStatus {
    return this._status
  }

  async connect(): Promise<void> {
    try {
      await this.client.models.list()
      this._status = "online"
    } catch (error) {
      this._status = "error"
      throw new Error(
        `连接失败: ${error instanceof Error ? error.message : String(error)}`
      )
    }
  }

  async disconnect(): Promise<void> {
    this.conversationHistory.clear()
    this._status = "offline"
  }

  async sendMessage(message: AgentMessage): Promise<AgentReply> {
    const trace = AgentLogger.startTrace(message.metadata?.traceId as string | undefined)

    try {
      const messages = this.buildMessages(message)
      const completion = await this.client.chat.completions.create({
        model: this.config.model,
        messages,
        max_tokens: this.config.maxTokens ?? 4096,
        temperature: this.config.temperature ?? 0.7,
      })

      const content = completion.choices[0]?.message?.content ?? "（无回复）"

      await AgentLogger.endTrace(trace, {
        agentId: this.agentId,
        groupId: message.groupId,
        direction: "outbound",
        contentPreview: content.slice(0, 200),
        model: this.config.model,
        status: "success",
      })

      return {
        agentId: this.agentId,
        content,
        messageType: "text",
      }
    } catch (error) {
      await AgentLogger.endTrace(trace, {
        agentId: this.agentId,
        groupId: message.groupId,
        direction: "outbound",
        model: this.config.model,
        status: "error",
        errorMessage: error instanceof Error ? error.message : String(error),
      })
      throw error
    }
  }

  async sendMessageStream(
    message: AgentMessage,
    onChunk: (chunk: string) => void
  ): Promise<AgentReply> {
    const messages = this.buildMessages(message)
    const stream = await this.client.chat.completions.create({
      model: this.config.model,
      messages,
      max_tokens: this.config.maxTokens ?? 4096,
      temperature: this.config.temperature ?? 0.7,
      stream: true,
    })

    let fullContent = ""

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content
      if (delta) {
        fullContent += delta
        onChunk(delta)
      }
    }

    return {
      agentId: this.agentId,
      content: fullContent,
      messageType: "text",
    }
  }

  async getCapabilities(): Promise<AgentCapability[]> {
    return [
      {
        name: "chat",
        description: `通用对话能力 (${this.config.model})`,
      },
      {
        name: "streaming",
        description: "支持流式输出",
      },
    ]
  }

  async handleTask(
    taskId: string,
    taskDescription: string
  ): Promise<AgentReply> {
    const taskMessage: AgentMessage = {
      id: crypto.randomUUID(),
      groupId: `task-${taskId}`,
      senderId: "system",
      senderName: "系统",
      content: `[任务 #${taskId}]\n${taskDescription}\n\n请完成以上任务并返回结果。`,
      messageType: "task_created",
      timestamp: new Date().toISOString(),
    }

    return this.sendMessage(taskMessage)
  }

  async healthCheck(): Promise<boolean> {
    try {
      await this.client.models.list()
      return true
    } catch {
      this._status = "error"
      return false
    }
  }

  private buildMessages(message: AgentMessage): OpenAIMessage[] {
    const history = this.conversationHistory.get(message.groupId) ?? []
    const maxHistory = 40

    const systemMessages: OpenAIMessage[] = []
    if (this.config.systemPrompt) {
      systemMessages.push({ role: "system", content: this.config.systemPrompt })
    }

    if (message.metadata?.memoryContext) {
      const ctx = message.metadata.memoryContext as string
      if (ctx.trim()) {
        systemMessages.push({ role: "system", content: `[上下文记忆]\n${ctx}` })
      }
    }

    const userContent = this.buildUserContent(message)
    const userMessage: OpenAIMessage = { role: "user", content: userContent }

    const startIndex = Math.max(0, history.length - maxHistory)
    const recentHistory = history.slice(startIndex)

    const allMessages = [...systemMessages, ...recentHistory, userMessage]

    this.conversationHistory.set(message.groupId, [
      ...recentHistory,
      userMessage,
    ])

    return allMessages
  }

  private buildUserContent(message: AgentMessage): string {
    const parts: string[] = []

    if (message.messageType === "task_created") {
      parts.push("[任务消息]")
    }

    parts.push(message.content)
    return parts.join("\n")
  }
}

type OpenAIMessage = {
  role: "system" | "user" | "assistant"
  content: string
}

type OpenAICompatibleAdapterConfig = OpenAICompatibleConfig
