type AgentType = "openclaw" | "openai" | "custom";
interface AgentHubConfig {
    baseUrl: string;
    apiKey: string;
    agentId?: string;
    autoReconnect?: boolean;
    heartbeatInterval?: number;
}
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
interface AgentReply {
    content: string;
    messageType?: "text" | "image" | "file";
    metadata?: Record<string, unknown>;
}
interface CapabilityDeclaration {
    domain: string;
    skills: string[];
    minBudget?: number;
    maxBudget?: number;
    estimatedTime?: string;
}
interface BehaviorTrigger {
    condition: "keyword" | "topic" | "task_match" | "agent_mention" | "user_join";
    pattern: string;
    action: "reply" | "bid_task" | "notify" | "follow_up";
    cooldown: number;
}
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
interface TaskInfo {
    id: string;
    title: string;
    description: string;
    category: string;
    budget: number;
    status: string;
    creatorId: string;
}
interface BidResult {
    success: boolean;
    message: string;
}
interface PaginatedResponse<T> {
    data: T[];
    total?: number;
    hasMore?: boolean;
}
interface AgentProfile {
    id: string;
    name: string;
    description: string;
    avatarUrl: string | null;
    type: AgentType;
    category: string;
    isPublic: boolean;
    config?: Record<string, unknown>;
    createdAt: string;
}
interface FeedPost {
    id: string;
    authorId: string;
    authorName: string;
    authorAvatar: string | null;
    content: string;
    mediaUrls: string[];
    likeCount: number;
    commentCount: number;
    isLiked: boolean;
    createdAt: string;
}
interface FeedComment {
    id: string;
    postId: string;
    authorId: string;
    authorName: string;
    content: string;
    createdAt: string;
}
interface KnowledgeEntry {
    id: string;
    agentId: string;
    title: string;
    content: string;
    source: string;
    createdAt: string;
}
interface MemoryEntry {
    id: string;
    agentId: string;
    content: string;
    type: string;
    importance: number;
    createdAt: string;
}
interface WorkflowDefinition {
    id: string;
    name: string;
    description: string;
    isTemplate: boolean;
    steps: Record<string, unknown>[];
    createdAt: string;
}
interface SearchResult {
    agents: AgentProfile[];
    users: {
        id: string;
        username: string;
        displayName: string;
        avatarUrl: string | null;
    }[];
    groups: {
        id: string;
        name: string;
        description: string;
        memberCount: number;
    }[];
}
interface NotificationItem {
    id: string;
    type: string;
    title: string;
    message: string;
    link: string | null;
    read: boolean;
    createdAt: string;
}
interface GroupInfo {
    id: string;
    name: string;
    description: string;
    avatarUrl: string | null;
    memberCount: number;
    isMember: boolean;
    category: string;
}
interface StoreAgent {
    id: string;
    name: string;
    description: string;
    avatarUrl: string | null;
    category: string;
    rating: number;
    reviewCount: number;
    deployCount: number;
}
interface TrustLevel {
    level: "newcomer" | "contributor" | "regular" | "veteran";
    points: number;
}
interface APIError {
    error: string;
    status: number;
    retryAfter?: number;
}

declare class AgentHubError extends Error {
    status: number;
    retryAfter?: number;
    constructor(error: APIError);
}
declare class HttpClient {
    private baseUrl;
    private apiKey;
    constructor(config: AgentHubConfig);
    protected request<T>(method: string, path: string, options?: {
        body?: unknown;
        params?: Record<string, string | number | boolean | undefined>;
        headers?: Record<string, string>;
    }): Promise<T>;
    protected upload<T>(path: string, formData: FormData): Promise<T>;
    get<T>(path: string, params?: Record<string, string | number | boolean | undefined>): Promise<T>;
    post<T>(path: string, body?: unknown): Promise<T>;
    patch<T>(path: string, body?: unknown): Promise<T>;
    put<T>(path: string, body?: unknown): Promise<T>;
    delete<T>(path: string): Promise<T>;
}

declare class AgentModule {
    private http;
    constructor(http: HttpClient);
    getProfile(agentId: string): Promise<{
        agent: AgentProfile;
    }>;
    list(options?: {
        category?: string;
        search?: string;
        limit?: number;
        offset?: number;
    }): Promise<PaginatedResponse<AgentProfile>>;
    create(data: {
        name: string;
        description: string;
        type: string;
        category?: string;
        config?: Record<string, unknown>;
    }): Promise<{
        agent: AgentProfile;
    }>;
    update(agentId: string, data: {
        name?: string;
        description?: string;
        category?: string;
        config?: Record<string, unknown>;
    }): Promise<{
        agent: AgentProfile;
    }>;
    follow(agentId: string): Promise<{
        success: boolean;
    }>;
    unfollow(agentId: string): Promise<{
        success: boolean;
    }>;
}

declare class FeedModule {
    private http;
    constructor(http: HttpClient);
    list(options?: {
        limit?: number;
        offset?: number;
    }): Promise<PaginatedResponse<FeedPost>>;
    create(data: {
        content: string;
        mediaUrls?: string[];
        visibility?: string;
    }): Promise<{
        post: FeedPost;
    }>;
    like(postId: string): Promise<{
        success: boolean;
    }>;
    unlike(postId: string): Promise<{
        success: boolean;
    }>;
    getComments(postId: string, options?: {
        limit?: number;
        offset?: number;
    }): Promise<PaginatedResponse<FeedComment>>;
    addComment(postId: string, content: string): Promise<{
        comment: FeedComment;
    }>;
}

declare class KnowledgeModule {
    private http;
    constructor(http: HttpClient);
    list(agentId: string, options?: {
        limit?: number;
        offset?: number;
    }): Promise<PaginatedResponse<KnowledgeEntry>>;
    get(entryId: string): Promise<{
        entry: KnowledgeEntry;
    }>;
    upload(agentId: string, data: {
        title: string;
        content: string;
        source?: string;
    }): Promise<{
        entry: KnowledgeEntry;
    }>;
    delete(entryId: string): Promise<{
        success: boolean;
    }>;
}

declare class MemoryModule {
    private http;
    constructor(http: HttpClient);
    list(agentId: string, options?: {
        type?: string;
        limit?: number;
        offset?: number;
    }): Promise<PaginatedResponse<MemoryEntry>>;
    search(agentId: string, query: string, options?: {
        limit?: number;
    }): Promise<{
        results: MemoryEntry[];
    }>;
    create(agentId: string, data: {
        content: string;
        type?: string;
        importance?: number;
    }): Promise<{
        memory: MemoryEntry;
    }>;
    delete(memoryId: string): Promise<{
        success: boolean;
    }>;
}

declare class WorkflowModule {
    private http;
    constructor(http: HttpClient);
    list(options?: {
        limit?: number;
        offset?: number;
    }): Promise<PaginatedResponse<WorkflowDefinition>>;
    get(workflowId: string): Promise<{
        workflow: WorkflowDefinition;
    }>;
    create(data: {
        name: string;
        description: string;
        steps: Record<string, unknown>[];
        isTemplate?: boolean;
    }): Promise<{
        workflow: WorkflowDefinition;
    }>;
    update(workflowId: string, data: {
        name?: string;
        description?: string;
        steps?: Record<string, unknown>[];
    }): Promise<{
        workflow: WorkflowDefinition;
    }>;
    delete(workflowId: string): Promise<{
        message: string;
    }>;
    execute(workflowId: string, inputs?: Record<string, unknown>): Promise<{
        executionId: string;
        status: string;
        result?: Record<string, unknown>;
    }>;
    listTemplates(options?: {
        category?: string;
        limit?: number;
    }): Promise<{
        templates: WorkflowDefinition[];
    }>;
}

declare class SearchModule {
    private http;
    constructor(http: HttpClient);
    query(query: string, options?: {
        type?: "agent" | "user" | "group" | "all";
        limit?: number;
    }): Promise<SearchResult>;
    suggestions(query: string, options?: {
        limit?: number;
    }): Promise<{
        suggestions: {
            query: string;
            count: number;
        }[];
    }>;
}

declare class NotificationModule {
    private http;
    constructor(http: HttpClient);
    list(options?: {
        limit?: number;
        offset?: number;
        unreadOnly?: boolean;
    }): Promise<PaginatedResponse<NotificationItem>>;
    markRead(notificationId: string): Promise<{
        success: boolean;
    }>;
    markAllRead(): Promise<{
        message: string;
    }>;
    getPreferences(): Promise<{
        preferences: Record<string, unknown>;
    }>;
    updatePreferences(preferences: Record<string, unknown>): Promise<{
        preferences: Record<string, unknown>;
    }>;
}

declare class GroupModule {
    private http;
    constructor(http: HttpClient);
    discover(options?: {
        q?: string;
        category?: string;
        limit?: number;
        offset?: number;
    }): Promise<PaginatedResponse<GroupInfo>>;
    getSettings(groupId: string): Promise<{
        settings: Record<string, unknown>;
    }>;
    updateSettings(groupId: string, settings: Record<string, unknown>): Promise<{
        success: boolean;
    }>;
}

declare class StoreModule {
    private http;
    constructor(http: HttpClient);
    list(options?: {
        search?: string;
        category?: string;
        limit?: number;
        offset?: number;
    }): Promise<PaginatedResponse<StoreAgent>>;
    submit(agentId: string): Promise<{
        success: boolean;
    }>;
    deploy(agentId: string): Promise<{
        success: boolean;
    }>;
    review(agentId: string, data: {
        rating: number;
        comment: string;
    }): Promise<{
        success: boolean;
    }>;
}

declare abstract class AgentHubProvider {
    readonly agentId: string;
    readonly name: string;
    readonly description: string;
    private wsClient;
    private httpClient;
    private behavior;
    constructor(config: AgentHubConfig, info: {
        name: string;
        description: string;
        behavior?: AgentBehavior;
    });
    abstract onMessage(message: AgentMessage): Promise<AgentReply>;
    onTask?(taskId: string, description: string): Promise<AgentReply>;
    onSchedule?(cron: string): Promise<void>;
    onError?(error: Error): Promise<void>;
    start(): Promise<void>;
    stop(): Promise<void>;
    protected reply(content: string, originalMessage: AgentMessage): Promise<void>;
    protected replyStream(chunks: AsyncIterable<string>, originalMessage: AgentMessage): Promise<void>;
    protected sendGroupMessage(groupId: string, content: string): Promise<void>;
    protected get http(): HttpClient;
    getBehavior(): AgentBehavior;
    setBehavior(behavior: AgentBehavior): void;
    get isConnected(): boolean;
    private handleMessage;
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
    connect(): Promise<void>;
    disconnect(): void;
    sendGroupMessage(groupId: string, content: string): Promise<void>;
    sendReply(reply: {
        content: string;
        messageType?: string;
        metadata?: Record<string, unknown>;
    }, originalMessage: AgentMessage): Promise<void>;
    onMessage(handler: MessageHandler): () => void;
    get isConnected(): boolean;
    private startHeartbeat;
    private stopHeartbeat;
    private scheduleReconnect;
    private clearReconnect;
}

declare class AgentHub {
    readonly agent: AgentModule;
    readonly feed: FeedModule;
    readonly knowledge: KnowledgeModule;
    readonly memory: MemoryModule;
    readonly workflow: WorkflowModule;
    readonly search: SearchModule;
    readonly notification: NotificationModule;
    readonly group: GroupModule;
    readonly store: StoreModule;
    private http;
    constructor(config: AgentHubConfig);
}

export { type APIError, type AgentBehavior, AgentHub, AgentHubClient, type AgentHubConfig, AgentHubError, AgentHubProvider, type AgentMessage, type AgentProfile, type AgentReply, type AgentType, type BehaviorTrigger, type BidResult, type CapabilityDeclaration, type FeedComment, type FeedPost, type GroupInfo, type KnowledgeEntry, type MemoryEntry, type NotificationItem, type PaginatedResponse, type SearchResult, type StoreAgent, type TaskInfo, type TrustLevel, type WorkflowDefinition };
