// ============================================================
// Docker 沙箱实现
// 使用 Docker 容器实现代码隔离执行
// 网络隔离 + 资源限制 + 自动清理
// ============================================================

import { exec } from "child_process";
import { promisify } from "util";
import { createLogger } from "@/lib/observability/app-logger";
import type {
  ISandbox,
  SandboxExecutionResult,
  SandboxResourceLimits,
} from "./types";
import { DEFAULT_RESOURCE_LIMITS } from "./types";

const log = createLogger("DockerSandbox");
const execAsync = promisify(exec);

const LANGUAGE_IMAGES: Record<string, string> = {
  javascript: "node:20-alpine",
  typescript: "node:20-alpine",
  python: "python:3.12-alpine",
};

const LANGUAGE_WRAPPERS: Record<string, (code: string) => string> = {
  javascript: (code) => code,
  typescript: (code) => code,
  python: (code) => code,
};

function generateContainerId(): string {
  return `sandbox_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export class DockerSandbox implements ISandbox {
  private readonly limits: SandboxResourceLimits;
  private readonly dockerImage: string;
  private activeContainers = new Set<string>();

  constructor(
    limits?: Partial<SandboxResourceLimits>,
    dockerImage?: string
  ) {
    this.limits = { ...DEFAULT_RESOURCE_LIMITS, ...limits };
    this.dockerImage = dockerImage ?? "node:20-alpine";
  }

  async execute(
    code: string,
    language: string,
    overrideLimits?: Partial<SandboxResourceLimits>
  ): Promise<SandboxExecutionResult> {
    const limits = { ...this.limits, ...overrideLimits };
    const image = LANGUAGE_IMAGES[language] ?? this.dockerImage;
    const containerId = generateContainerId();
    this.activeContainers.add(containerId);

    const startTime = Date.now();

    try {
      await this.pullImageIfNeeded(image);

      const wrappedCode = (LANGUAGE_WRAPPERS[language] ?? LANGUAGE_WRAPPERS.javascript)(code);

      const cpuQuota = Math.ceil((limits.maxCpuMs / 1000) * 100000);
      const memoryBytes = limits.maxMemoryMb * 1024 * 1024;
      const networkFlag = limits.networkAccess ? "" : "--network none";

      const ext = language === "python" ? ".py" : ".js";
      const containerFilePath = `/tmp/sandbox_${containerId}${ext}`;
      const command = language === "python"
        ? `python3 ${containerFilePath}`
        : `node ${containerFilePath}`;

      const dockerCmd = [
        "docker run",
        `--name ${containerId}`,
        `--memory ${memoryBytes}`,
        `--memory-swap ${memoryBytes}`,
        `--cpu-quota ${cpuQuota}`,
        networkFlag,
        `--stop-timeout ${Math.ceil(limits.maxTimeoutMs / 1000)}`,
        "--rm",
        image,
        "sh -c",
        `'cat > ${containerFilePath} << 'SANDBOX_EOF'\n${wrappedCode}\nSANDBOX_EOF\n&& timeout ${Math.ceil(limits.maxTimeoutMs / 1000)} ${command}'`,
      ].join(" ");

      const { stdout, stderr } = await execAsync(dockerCmd, {
        timeout: limits.maxTimeoutMs + 10000,
        maxBuffer: limits.maxOutputBytes,
      });

      const durationMs = Date.now() - startTime;

      return {
        success: !stderr || stdout.length > 0,
        stdout: (stdout ?? "").slice(0, limits.maxOutputBytes),
        stderr: (stderr ?? "").slice(0, limits.maxOutputBytes),
        exitCode: 0,
        durationMs,
        memoryUsedMb: limits.maxMemoryMb,
        timedOut: false,
      };
    } catch (err) {
      const durationMs = Date.now() - startTime;
      const error = err as Error & { killed?: boolean; signal?: string; stderr?: string; stdout?: string; code?: string };

      if (error.killed || error.signal === "SIGTERM" || error.code === "ETIMEDOUT") {
        return {
          success: false,
          stdout: (error.stdout ?? "").slice(0, limits.maxOutputBytes),
          stderr: `执行超时（${limits.maxTimeoutMs}ms）`,
          exitCode: null,
          durationMs,
          memoryUsedMb: 0,
          timedOut: true,
        };
      }

      return {
        success: false,
        stdout: (error.stdout ?? "").slice(0, limits.maxOutputBytes),
        stderr: (error.stderr ?? error.message ?? "Unknown error").slice(0, limits.maxOutputBytes),
        exitCode: 1,
        durationMs,
        memoryUsedMb: 0,
        timedOut: false,
        error: error.stderr ?? error.message,
      };
    } finally {
      this.activeContainers.delete(containerId);
      await this.removeContainer(containerId).catch(e => log.warn("容器移除失败", { containerId, error: e instanceof Error ? e.message : String(e) }));
    }
  }

  private async pullImageIfNeeded(image: string): Promise<void> {
    try {
      await execAsync(`docker image inspect ${image}`, { timeout: 5000 });
    } catch {
      log.info(`拉取 Docker 镜像: ${image}`);
      await execAsync(`docker pull ${image}`, { timeout: 120000 });
    }
  }

  private async removeContainer(containerId: string): Promise<void> {
    try {
      await execAsync(`docker rm -f ${containerId}`, { timeout: 5000 });
    } catch {
    }
  }

  async healthCheck() {
    try {
      const { stdout } = await execAsync("docker info --format '{{.ServerVersion}}'", {
        timeout: 5000,
      });

      if (stdout.trim()) {
        return {
          healthy: true,
          message: `Docker 运行正常 (版本: ${stdout.trim()})`,
        };
      }

      return { healthy: false, message: "Docker 未响应" };
    } catch (err) {
      return {
        healthy: false,
        message: `Docker 不可用: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  getType() {
    return "docker" as const;
  }

  async cleanup(): Promise<void> {
    const removals = Array.from(this.activeContainers).map((id) =>
      this.removeContainer(id).catch(e => log.warn("容器清理失败", { id, error: e instanceof Error ? e.message : String(e) }))
    );
    await Promise.all(removals);
    this.activeContainers.clear();
  }
}
