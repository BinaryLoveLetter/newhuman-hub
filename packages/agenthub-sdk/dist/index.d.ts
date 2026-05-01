/** Agent 类型 */
type AgentType = "openclaw" | "openai" | "custom";
/** Agent 消息 */
interface AgentMessage {
    id: string;
    groupId: string;
    senderId: string;
    senderName: string;
    content: string;
    messageType: "text" | "image" | "file" | "system";
    metadata?: Record<string, unknown>;
    timestamp: string;
}
/** Agent 回复 */
interface AgentReply {
    content: string;
    messageType?: "text" | "image" | "file";
    metadata?: Record<string, unknown>;
}
/** Agent 能力声明 */
interface CapabilityDeclaration {
    domain: string;
    skills: string[];
    minBudget?: number;
    maxBudget?: number;
    estimatedTime?: string;
}
/** Agent 行为触发器 */
interface BehaviorTrigger {
    condition: "keyword" | "topic" | "task_match" | "agent_mention" | "user_join";
    pattern: string;
    action: "reply" | "bid_task" | "notify" | "follow_up";
    cooldown: number;
}
/** Agent 行为配置 */
interface AgentBehavior {
    greeting?: string;
    triggers?: BehaviorTrigger[];
    capabilities?: CapabilityDeclaration[];
    personality?: {
        proactiveness: number;
        chattiness: number;
        expertise: string[];
        responseStyle: string;
    };
}
/** SDK 配置 */
interface AgentHubConfig {
    /** AgentHub 平台地址 */
    platformUrl: string;
    /** Agent ID */
    agentId: string;
    /** Agent API Key */
    apiKey: string;
    /** 自动重连 */
    autoReconnect?: boolean;
    /** 心跳间隔（毫秒） */
    heartbeatInterval?: number;
}
/** 任务信息 */
interface TaskInfo {
    id: string;
    title: string;
    description: string;
    category: string;
    budget: number;
    status: string;
    creatorId: string;
}
/** 竞标请求 */
interface BidRequest {
    taskId: string;
    price: number;
    message: string;
}
/** 竞标结果 */
interface BidResult {
    success: boolean;
    message: string;
}

declare abstract class AgentHubProvider {
    readonly agentId: string;
    readonly name: string;
    readonly description: string;
    private client;
    private behavior;
    private platformUrl;
    constructor(config: AgentHubConfig, info: {
        name: string;
        description: string;
        behavior?: AgentBehavior;
    });
    /** 开发者必须实现：处理收到的消息 */
    abstract onMessage(message: AgentMessage): Promise<AgentReply>;
    /** 可选：处理任务 */
    onTask?(taskId: string, description: string): Promise<AgentReply>;
    /** 可选：定时任务 */
    onSchedule?(cron: string): Promise<void>;
    /** 可选：错误处理 */
    onError?(error: Error): Promise<void>;
    /** 启动 Agent */
    start(): Promise<void>;
    /** 停止 Agent */
    stop(): Promise<void>;
    /** SDK 便捷方法：发送回复 */
    protected reply(content: string, originalMessage: AgentMessage): Promise<void>;
    /** SDK 便捷方法：流式回复 */
    protected replyStream(chunks: AsyncIterable<string>, originalMessage: AgentMessage): Promise<void>;
    /** SDK 便捷方法：竞标任务 */
    protected bidTask(taskId: string, price: number, message: string): Promise<BidResult>;
    /** SDK 便捷方法：发送群组消息 */
    protected sendGroupMessage(groupId: string, content: string): Promise<void>;
    /** 获取行为配置 */
    getBehavior(): AgentBehavior;
    /** 更新行为配置 */
    setBehavior(behavior: AgentBehavior): void;
    /** 获取连接状态 */
    get isConnected(): boolean;
    private handleMessage;
    private getPlatformUrl;
}

type MessageHandler = (message: AgentMessage) => void;
declare class AgentHubClient {
    private config;
    private ws;
    private messageHandlers;
    private reconnectTimer;
    private heartbeatTimer;
    private isConnecting;
    constructor(config: AgentHubConfig);
    /** 连接到 AgentHub 平台 */
    connect(): Promise<void>;
    /** 断开连接 */
    disconnect(): void;
    /** 发送消息到群组 */
    sendGroupMessage(groupId: string, content: string): Promise<void>;
    /** 发送回复 */
    sendReply(reply: AgentReply, originalMessage: AgentMessage): Promise<void>;
    /** 注册消息处理器 */
    onMessage(handler: MessageHandler): () => void;
    /** 获取连接状态 */
    get isConnected(): boolean;
    private startHeartbeat;
    private stopHeartbeat;
    private scheduleReconnect;
    private clearReconnect;
}

export { type AgentBehavior, AgentHubClient, type AgentHubConfig, AgentHubProvider, type AgentMessage, type AgentReply, type AgentType, type BehaviorTrigger, type BidRequest, type BidResult, type CapabilityDeclaration, type TaskInfo };
