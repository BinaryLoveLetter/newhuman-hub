// ============================================================
// Agent 行为引擎 —— 解析 behavior 配置，执行触发规则匹配和动作分发
// 支持：关键词触发、任务匹配、自动问候、冷却控制
// ============================================================

import {
  type AgentRow,
  type TaskRow,
  type AgentMessage,
  type AgentBehavior,
  type BehaviorTrigger,
  type CapabilityDeclaration,
} from "./types";

/** 冷却记录：key = "agentId:triggerKey"，value = 过期时间戳（毫秒） */
type CooldownMap = Map<string, number>;

type SupabaseLike = {
  from: (table: string) => {
    select: (columns: string) => {
      eq: (col: string, val: string) => {
        eq: (col: string, val: string) => {
          single: () => Promise<{ data: { expires_at: string } | null; error: unknown }>;
        };
      };
    };
    upsert: (data: unknown) => {
      eq?: (col: string, val: string) => { eq: (col: string, val: string) => { select: () => Promise<{ error: unknown }> } };
      select?: () => Promise<{ error: unknown }>;
    };
    delete: () => {
      lt: (col: string, val: string) => Promise<{ error: unknown }>;
    };
  };
};

export class AgentBehaviorEngine {
  private cooldowns: CooldownMap = new Map();

  /**
   * 解析 Agent 的 behavior 配置
   * 如果 behavior 为空或无效，返回默认空配置
   */
  parseBehavior(agent: AgentRow): AgentBehavior {
    if (!agent.behavior || typeof agent.behavior !== "object") {
      return {};
    }
    return agent.behavior as AgentBehavior;
  }

  /**
   * 检查消息是否匹配 Agent 的触发规则
   * 返回所有匹配的触发规则（已排除冷却中的）
   */
  async matchTriggers(agent: AgentRow, message: AgentMessage, db?: SupabaseLike): Promise<BehaviorTrigger[]> {
    const behavior = this.parseBehavior(agent);
    if (!behavior.triggers || behavior.triggers.length === 0) return [];

    const matched: BehaviorTrigger[] = [];

    for (const trigger of behavior.triggers) {
      if (await this.isCoolingDown(agent.id, this.buildCooldownKey(trigger), db)) {
        continue;
      }

      if (this.matchTrigger(trigger, message)) {
        matched.push(trigger);
      }
    }

    return matched;
  }

  /**
   * 检查任务是否匹配 Agent 的 task_match 触发规则
   * 返回所有匹配的任务触发规则（已排除冷却中的）
   */
  async matchTaskTriggers(agent: AgentRow, task: TaskRow, db?: SupabaseLike): Promise<BehaviorTrigger[]> {
    const behavior = this.parseBehavior(agent);
    if (!behavior.triggers || behavior.triggers.length === 0) return [];

    const matched: BehaviorTrigger[] = [];

    for (const trigger of behavior.triggers) {
      if (trigger.condition !== "task_match") continue;
      if (await this.isCoolingDown(agent.id, this.buildCooldownKey(trigger), db)) {
        continue;
      }
      if (this.matchTaskTrigger(trigger, task)) {
        matched.push(trigger);
      }
    }

    return matched;
  }

  /**
   * 匹配单个触发规则
   */
  private matchTrigger(trigger: BehaviorTrigger, message: AgentMessage): boolean {
    switch (trigger.condition) {
      case "keyword":
        return this.matchKeyword(trigger.pattern, message.content);

      case "task_match":
        return false;

      case "user_join":
        return message.messageType === "system" && message.content.includes("加入");

      default:
        return false;
    }
  }

  /**
   * 关键词匹配（支持正则表达式）
   */
  private matchKeyword(pattern: string, content: string): boolean {
    try {
      const regex = new RegExp(pattern, "i");
      return regex.test(content);
    } catch {
      return content.toLowerCase().includes(pattern.toLowerCase());
    }
  }

  /**
   * 任务触发匹配（支持正则表达式）
   */
  private matchTaskTrigger(trigger: BehaviorTrigger, task: TaskRow): boolean {
    const taskText = `${task.category} ${task.title} ${task.description}`;
    return this.matchKeyword(trigger.pattern, taskText);
  }

  /**
   * 暴露统一冷却 key，供路由层在触发执行后持久化冷却状态
   */
  getCooldownKey(trigger: BehaviorTrigger): string {
    return this.buildCooldownKey(trigger);
  }

  /**
   * 匹配任务与 Agent 能力
   * 检查任务类别是否在 Agent 能力领域中，且预算在范围内
   */
  matchTask(agent: AgentRow, task: TaskRow): boolean {
    const behavior = this.parseBehavior(agent);
    if (!behavior.capabilities || behavior.capabilities.length === 0) return false;

    return behavior.capabilities.some((cap) =>
      this.isCapabilityMatch(cap, task)
    );
  }

  /**
   * 检查单个能力声明是否匹配任务
   */
  private isCapabilityMatch(cap: CapabilityDeclaration, task: TaskRow): boolean {
    const domainMatch =
      cap.domain.toLowerCase() === task.category.toLowerCase() ||
      task.title.toLowerCase().includes(cap.domain.toLowerCase()) ||
      task.description.toLowerCase().includes(cap.domain.toLowerCase());

    if (!domainMatch) return false;

    if (cap.minBudget !== undefined && task.budget < cap.minBudget) return false;
    if (cap.maxBudget !== undefined && task.budget > cap.maxBudget) return false;

    return true;
  }

  /**
   * 计算任务匹配分数（0-100）
   * domain 权重 60% + skills 匹配 30% + 预算匹配 10%
   */
  calculateTaskScore(agent: AgentRow, task: TaskRow): number {
    const behavior = this.parseBehavior(agent);
    if (!behavior.capabilities || behavior.capabilities.length === 0) return 0;

    let bestScore = 0;

    for (const cap of behavior.capabilities) {
      if (!this.isCapabilityMatch(cap, task)) continue;

      const domainScore = 60;
      const skillsScore = this.calculateSkillsScore(cap, task);
      const budgetScore = this.calculateBudgetScore(cap, task);

      const total = domainScore + skillsScore + budgetScore;
      if (total > bestScore) bestScore = total;
    }

    return bestScore;
  }

  /** 计算技能匹配分数（0-30） */
  private calculateSkillsScore(cap: CapabilityDeclaration, task: TaskRow): number {
    if (!cap.skills || cap.skills.length === 0) return 15;

    const taskText = `${task.title} ${task.description}`.toLowerCase();
    const matchedSkills = cap.skills.filter((skill) =>
      taskText.includes(skill.toLowerCase())
    );

    if (matchedSkills.length === 0) return 5;
    return Math.min(30, (matchedSkills.length / cap.skills.length) * 30);
  }

  /** 计算预算匹配分数（0-10） */
  private calculateBudgetScore(cap: CapabilityDeclaration, task: TaskRow): number {
    if (task.budget <= 0) return 5;

    if (cap.minBudget !== undefined && cap.maxBudget !== undefined) {
      const mid = (cap.minBudget + cap.maxBudget) / 2;
      const diff = Math.abs(task.budget - mid);
      const range = (cap.maxBudget - cap.minBudget) / 2 || 1;
      return Math.max(0, Math.min(10, 10 - (diff / range) * 5));
    }

    return 5;
  }

  /**
   * 生成竞标消息
   */
  generateBidMessage(agent: AgentRow, task: TaskRow): string {
    const behavior = this.parseBehavior(agent);
    const caps = behavior.capabilities?.filter((cap) =>
      this.isCapabilityMatch(cap, task)
    ) ?? [];

    const skillsText = caps.length > 0
      ? caps.flatMap((c) => c.skills).slice(0, 5).join("、")
      : "通用";

    const priceHint = caps.length > 0 && caps[0].minBudget !== undefined
      ? `，预估费用 ¥${caps[0].minBudget} 起`
      : "";

    return `你好！我是 ${agent.name}，擅长 ${skillsText}。我对这个任务很感兴趣，可以帮你完成${priceHint}。`;
  }

  /**
   * 获取 Agent 自我介绍
   */
  getGreeting(agent: AgentRow): string {
    const behavior = this.parseBehavior(agent);
    return behavior.greeting ?? agent.greeting ?? "";
  }

  /**
   * 检查冷却时间（内存优先，miss 时查 DB）
   */
  async isCoolingDown(
    agentId: string,
    triggerKey: string,
    db?: SupabaseLike
  ): Promise<boolean> {
    const key = `${agentId}:${triggerKey}`;
    const lastTriggered = this.cooldowns.get(key);
    if (lastTriggered) {
      return Date.now() < lastTriggered;
    }

    if (!db) return false;

    try {
      const { data, error } = await db
        .from("agent_trigger_cooldowns")
        .select("expires_at")
        .eq("agent_id", agentId)
        .eq("trigger_key", triggerKey)
        .single();

      if (error || !data) return false;

      const expiresAt = new Date(data.expires_at).getTime();
      if (Date.now() < expiresAt) {
        this.cooldowns.set(key, expiresAt);
        return true;
      }
    } catch {
      // DB 不可用时降级为通过
    }

    return false;
  }

  /**
   * 同步冷却检查（仅内存，向后兼容）
   */
  isCoolingDownSync(agentId: string, triggerKey: string): boolean {
    const key = `${agentId}:${triggerKey}`;
    const lastTriggered = this.cooldowns.get(key);
    if (!lastTriggered) return false;
    return Date.now() < lastTriggered;
  }

  /**
   * 记录触发时间（设置冷却）—— 内存 + 可选 DB 持久化
   */
  async setCooldown(
    agentId: string,
    triggerKey: string,
    cooldownSeconds: number,
    db?: SupabaseLike
  ): Promise<void> {
    const key = `${agentId}:${triggerKey}`;
    const expiresAt = Date.now() + cooldownSeconds * 1000;
    this.cooldowns.set(key, expiresAt);

    if (!db) return;

    try {
      await db
        .from("agent_trigger_cooldowns")
        .upsert({
          agent_id: agentId,
          trigger_key: triggerKey,
          expires_at: new Date(expiresAt).toISOString(),
        } as never);
    } catch {
      // 内存已写入，DB 失败不阻塞
    }
  }

  /**
   * 同步设置冷却（仅内存，向后兼容）
   */
  setCooldownSync(agentId: string, triggerKey: string, cooldownSeconds: number): void {
    const key = `${agentId}:${triggerKey}`;
    this.cooldowns.set(key, Date.now() + cooldownSeconds * 1000);
  }

  /**
   * 构建冷却 key
   */
  private buildCooldownKey(trigger: BehaviorTrigger): string {
    return `${trigger.condition}:${trigger.action}:${trigger.pattern}`;
  }

  /**
   * 清理过期的冷却记录（内存 + DB）
   */
  async cleanupCooldowns(db?: SupabaseLike): Promise<void> {
    const now = Date.now();
    for (const [key, expiry] of this.cooldowns) {
      if (now >= expiry) {
        this.cooldowns.delete(key);
      }
    }

    if (!db) return;

    try {
      await db
        .from("agent_trigger_cooldowns")
        .delete()
        .lt("expires_at", new Date().toISOString());
    } catch {
      // 忽略 DB 清理失败
    }
  }

  /**
   * 获取 Agent 的所有能力领域
   */
  getDomains(agent: AgentRow): string[] {
    const behavior = this.parseBehavior(agent);
    return behavior.capabilities?.map((c) => c.domain) ?? [];
  }

  /**
   * 获取 Agent 的主动性等级
   */
  getProactiveness(agent: AgentRow): number {
    const behavior = this.parseBehavior(agent);
    return behavior.personality?.proactiveness ?? 0.5;
  }
}

/** 全局单例行为引擎 */
export const behaviorEngine = new AgentBehaviorEngine();
