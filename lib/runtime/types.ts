// ============================================================
// 沙箱运行时类型定义
// 定义沙箱接口、配置、执行结果等核心类型
// ============================================================

export type SandboxType = "process" | "docker";

export interface SandboxResourceLimits {
  maxCpuMs: number;
  maxMemoryMb: number;
  maxTimeoutMs: number;
  maxOutputBytes: number;
  networkAccess: boolean;
}

export interface SandboxConfig {
  type: SandboxType;
  limits: SandboxResourceLimits;
  dockerImage?: string;
  workingDir?: string;
  env?: Record<string, string>;
}

export interface SandboxExecutionResult {
  success: boolean;
  stdout: string;
  stderr: string;
  exitCode: number | null;
  durationMs: number;
  memoryUsedMb: number;
  timedOut: boolean;
  error?: string;
}

export interface ISandbox {
  execute(
    code: string,
    language: string,
    config?: Partial<SandboxResourceLimits>
  ): Promise<SandboxExecutionResult>;

  healthCheck(): Promise<{ healthy: boolean; message: string }>;

  getType(): SandboxType;

  cleanup(): Promise<void>;
}

export const DEFAULT_RESOURCE_LIMITS: SandboxResourceLimits = {
  maxCpuMs: 30000,
  maxMemoryMb: 256,
  maxTimeoutMs: 30000,
  maxOutputBytes: 1024 * 1024,
  networkAccess: false,
};

export const SUPPORTED_LANGUAGES = ["javascript", "typescript", "python"] as const;
export type SupportedLanguage = (typeof SUPPORTED_LANGUAGES)[number];
