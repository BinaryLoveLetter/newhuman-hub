// ============================================================
// 沙箱工厂 + 健康检查
// 根据环境变量 SANDBOX_TYPE 选择进程沙箱或 Docker 沙箱
// 提供统一的健康检查入口
// ============================================================

import { ProcessSandbox } from "./process-sandbox";
import { DockerSandbox } from "./docker-sandbox";
import { createLogger } from "@/lib/observability/app-logger";
import type {
  ISandbox,
  SandboxConfig,
  SandboxResourceLimits,
  SandboxType,
} from "./types";
import { DEFAULT_RESOURCE_LIMITS } from "./types";

const log = createLogger("SandboxFactory");

class SandboxFactory {
  private static instance: ISandbox | null = null;
  private static currentType: SandboxType | null = null;

  static create(config?: Partial<SandboxConfig>): ISandbox {
    const type: SandboxType =
      config?.type ??
      (process.env.SANDBOX_TYPE as SandboxType) ??
      "process";

    const limits: SandboxResourceLimits = {
      ...DEFAULT_RESOURCE_LIMITS,
      ...config?.limits,
    };

    if (type === "docker") {
      log.info("创建 Docker 沙箱");
      return new DockerSandbox(limits, config?.dockerImage);
    }

    log.info("创建进程沙箱");
    return new ProcessSandbox(limits);
  }

  static getInstance(config?: Partial<SandboxConfig>): ISandbox {
    const type: SandboxType =
      config?.type ??
      (process.env.SANDBOX_TYPE as SandboxType) ??
      "process";

    if (SandboxFactory.instance && SandboxFactory.currentType === type) {
      return SandboxFactory.instance;
    }

    SandboxFactory.instance = SandboxFactory.create(config);
    SandboxFactory.currentType = type;
    return SandboxFactory.instance;
  }

  static resetInstance(): void {
    if (SandboxFactory.instance) {
      SandboxFactory.instance.cleanup().catch(e => log.warn("沙箱清理失败", { error: e instanceof Error ? e.message : String(e) }));
    }
    SandboxFactory.instance = null;
    SandboxFactory.currentType = null;
  }
}

async function checkSandboxHealth(): Promise<{
  process: { healthy: boolean; message: string };
  docker: { healthy: boolean; message: string };
  active: SandboxType;
}> {
  const processSandbox = new ProcessSandbox();
  const processHealth = await processSandbox.healthCheck();

  const dockerSandbox = new DockerSandbox();
  const dockerHealth = await dockerSandbox.healthCheck();

  const active: SandboxType =
    (process.env.SANDBOX_TYPE as SandboxType) ?? "process";

  return {
    process: processHealth,
    docker: dockerHealth,
    active,
  };
}

export { SandboxFactory, checkSandboxHealth };
