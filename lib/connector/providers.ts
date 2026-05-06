export interface ProviderDefinition {
  id: string
  name: string
  envApiKey: string
  defaultBaseUrl: string
  defaultModel: string
  requiresAssistantId: boolean
  description: string
}

export const PROVIDER_REGISTRY: Record<string, ProviderDefinition> = {
  openai: {
    id: "openai",
    name: "OpenAI",
    envApiKey: "OPENAI_API_KEY",
    defaultBaseUrl: "https://api.openai.com/v1",
    defaultModel: "gpt-4o",
    requiresAssistantId: true,
    description: "OpenAI GPT 系列模型（Assistants API）",
  },
  deepseek: {
    id: "deepseek",
    name: "DeepSeek",
    envApiKey: "DEEPSEEK_API_KEY",
    defaultBaseUrl: "https://api.deepseek.com/v1",
    defaultModel: "deepseek-chat",
    requiresAssistantId: false,
    description: "深度求索 DeepSeek-V3/R1 模型",
  },
  anthropic: {
    id: "anthropic",
    name: "Anthropic Claude",
    envApiKey: "ANTHROPIC_API_KEY",
    defaultBaseUrl: "https://api.anthropic.com/v1",
    defaultModel: "claude-sonnet-4-20250514",
    requiresAssistantId: false,
    description: "Anthropic Claude 系列模型",
  },
  google: {
    id: "google",
    name: "Google Gemini",
    envApiKey: "GOOGLE_API_KEY",
    defaultBaseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    defaultModel: "gemini-2.5-pro",
    requiresAssistantId: false,
    description: "Google Gemini 系列模型",
  },
  mistral: {
    id: "mistral",
    name: "Mistral AI",
    envApiKey: "MISTRAL_API_KEY",
    defaultBaseUrl: "https://api.mistral.ai/v1",
    defaultModel: "mistral-large-latest",
    requiresAssistantId: false,
    description: "Mistral AI 开源/商业模型",
  },
  groq: {
    id: "groq",
    name: "Groq",
    envApiKey: "GROQ_API_KEY",
    defaultBaseUrl: "https://api.groq.com/openai/v1",
    defaultModel: "llama-3.3-70b-versatile",
    requiresAssistantId: false,
    description: "Groq 超快推理（LPU 加速）",
  },
  openrouter: {
    id: "openrouter",
    name: "OpenRouter",
    envApiKey: "OPENROUTER_API_KEY",
    defaultBaseUrl: "https://openrouter.ai/api/v1",
    defaultModel: "openai/gpt-4o",
    requiresAssistantId: false,
    description: "OpenRouter 多模型聚合网关",
  },
  together: {
    id: "together",
    name: "Together AI",
    envApiKey: "TOGETHER_API_KEY",
    defaultBaseUrl: "https://api.together.xyz/v1",
    defaultModel: "meta-llama/Llama-4-Maverick-17B-128E-Instruct-FP8",
    requiresAssistantId: false,
    description: "Together AI 开源模型推理",
  },
  minimax: {
    id: "minimax",
    name: "MiniMax",
    envApiKey: "MINIMAX_API_KEY",
    defaultBaseUrl: "https://api.minimax.chat/v1",
    defaultModel: "MiniMax-M2.7",
    requiresAssistantId: false,
    description: "MiniMax 海螺 AI",
  },
  mimo: {
    id: "mimo",
    name: "MiMo",
    envApiKey: "MIMO_API_KEY",
    defaultBaseUrl: "https://token-plan-cn.xiaomimimo.com/v1",
    defaultModel: "mimo-v2.5-pro",
    requiresAssistantId: false,
    description: "小米 MiMo 系列模型",
  },
  custom: {
    id: "custom",
    name: "自定义（OpenAI 兼容）",
    envApiKey: "",
    defaultBaseUrl: "",
    defaultModel: "",
    requiresAssistantId: false,
    description: "任意 OpenAI 兼容 API（vLLM / Ollama / LM Studio 等）",
  },
}

export function getProvider(providerId: string): ProviderDefinition | undefined {
  return PROVIDER_REGISTRY[providerId]
}

export const PROVIDER_LIST: ProviderDefinition[] = Object.values(PROVIDER_REGISTRY)

export const NON_ASSISTANT_PROVIDERS = PROVIDER_LIST.filter((p) => !p.requiresAssistantId)
