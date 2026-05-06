// ============================================================
// 进程级沙箱实现
// 使用 Node.js worker_threads + vm 模块实现代码隔离执行
// 限制 CPU 时间、内存大小、执行超时
//
// ⚠️ 安全警告：Node.js vm 模块不是安全沙箱机制（官方声明）
// 当前实现通过 Worker 线程隔离 + 资源限制降低风险，但
// 无法保证完全防止恶意代码逃逸。仅适用于受信任的代码执行。
// 如需执行不可信代码，请使用 Docker 沙箱（docker-sandbox.ts）
// ============================================================

import { Worker } from "worker_threads";
import { createLogger } from "@/lib/observability/app-logger";
import type {
  ISandbox,
  SandboxExecutionResult,
  SandboxResourceLimits,
} from "./types";
import { DEFAULT_RESOURCE_LIMITS } from "./types";

const log = createLogger("ProcessSandbox");

const WORKER_CODE = `
const { parentPort, workerData } = require('worker_threads');
const vm = require('vm');

const { code, language, limits } = workerData;

async function run() {
  const startTime = Date.now();
  let stdout = '';
  let stderr = '';

  const fakeConsole = {
    log: (...args) => { stdout += args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' ') + '\\n'; },
    error: (...args) => { stderr += args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' ') + '\\n'; },
    warn: (...args) => { stdout += args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' ') + '\\n'; },
    info: (...args) => { stdout += args.map(a => typeof a === 'string' ? a : JSON.stringify(a)).join(' ') + '\\n'; },
  };

  try {
    if (language === 'javascript' || language === 'typescript') {
      const wrappedCode = '(async () => { ' + code + ' })()';

      const context = vm.createContext({
        console: fakeConsole,
        setTimeout,
        setInterval,
        clearTimeout,
        clearInterval,
        Date,
        Math,
        JSON,
        Array,
        Object,
        String,
        Number,
        Boolean,
        Map,
        Set,
        Promise,
        Error,
        TypeError,
        RangeError,
        parseInt,
        parseFloat,
        isNaN,
        isFinite,
        encodeURIComponent,
        decodeURIComponent,
        encodeURI,
        decodeURI,
        Buffer,
        process: { env: {} },
        require: undefined,
        module: undefined,
        exports: undefined,
        __filename: undefined,
        __dirname: undefined,
        global: undefined,
        GLOBAL: undefined,
        root: undefined,
      });

      const script = new vm.Script(wrappedCode, {
        filename: 'sandbox.js',
        timeout: limits.maxTimeoutMs,
      });

      await script.runInContext(context, {
        timeout: limits.maxTimeoutMs,
        microtaskMode: 'afterEvaluate',
      });
    } else {
      stderr += 'Unsupported language: ' + language;
    }

    parentPort.postMessage({
      success: stderr.length === 0 || stdout.length > 0,
      stdout: stdout.slice(0, limits.maxOutputBytes),
      stderr: stderr.slice(0, limits.maxOutputBytes),
      exitCode: stderr.length > 0 && stdout.length === 0 ? 1 : 0,
      durationMs: Date.now() - startTime,
      timedOut: false,
    });
  } catch (err) {
    const isTimeout = err.code === 'ERR_SCRIPT_EXECUTION_TIMEOUT';
    parentPort.postMessage({
      success: false,
      stdout: stdout.slice(0, limits.maxOutputBytes),
      stderr: (isTimeout ? 'Execution timed out after ' + limits.maxTimeoutMs + 'ms' : String(err.message || err)).slice(0, limits.maxOutputBytes),
      exitCode: isTimeout ? null : 1,
      durationMs: Date.now() - startTime,
      timedOut: isTimeout,
    });
  }
}

run();
`;

export class ProcessSandbox implements ISandbox {
  private readonly limits: SandboxResourceLimits;

  constructor(limits?: Partial<SandboxResourceLimits>) {
    this.limits = { ...DEFAULT_RESOURCE_LIMITS, ...limits };
  }

  async execute(
    code: string,
    language: string,
    overrideLimits?: Partial<SandboxResourceLimits>
  ): Promise<SandboxExecutionResult> {
    const limits = { ...this.limits, ...overrideLimits };
    const startTime = Date.now();

    return new Promise<SandboxExecutionResult>((resolve) => {
      const timeout = setTimeout(() => {
        resolve({
          success: false,
          stdout: "",
          stderr: `执行超时（${limits.maxTimeoutMs}ms）`,
          exitCode: null,
          durationMs: Date.now() - startTime,
          memoryUsedMb: 0,
          timedOut: true,
        });
      }, limits.maxTimeoutMs + 2000);

      try {
        const worker = new Worker(WORKER_CODE, {
          eval: true,
          workerData: { code, language, limits },
          resourceLimits: {
            maxOldGenerationSizeMb: limits.maxMemoryMb,
            maxYoungGenerationSizeMb: Math.ceil(limits.maxMemoryMb / 4),
            stackSizeMb: 4,
          },
        });

        worker.on("message", (result: SandboxExecutionResult) => {
          clearTimeout(timeout);
          worker.terminate();
          resolve({
            ...result,
            memoryUsedMb: limits.maxMemoryMb,
          });
        });

        worker.on("error", (err) => {
          clearTimeout(timeout);
          worker.terminate();
          resolve({
            success: false,
            stdout: "",
            stderr: err.message,
            exitCode: 1,
            durationMs: Date.now() - startTime,
            memoryUsedMb: 0,
            timedOut: false,
            error: err.message,
          });
        });

        worker.on("exit", (code) => {
          clearTimeout(timeout);
          if (code !== 0) {
            resolve({
              success: false,
              stdout: "",
              stderr: `Worker exited with code ${code}`,
              exitCode: code,
              durationMs: Date.now() - startTime,
              memoryUsedMb: 0,
              timedOut: false,
            });
          }
        });
      } catch (err) {
        clearTimeout(timeout);
        const message = err instanceof Error ? err.message : String(err);
        log.error("进程沙箱启动失败", err);
        resolve({
          success: false,
          stdout: "",
          stderr: message,
          exitCode: 1,
          durationMs: Date.now() - startTime,
          memoryUsedMb: 0,
          timedOut: false,
          error: message,
        });
      }
    });
  }

  async healthCheck() {
    try {
      const result = await this.execute("console.log('ok');", "javascript", {
        maxTimeoutMs: 5000,
      });
      return {
        healthy: result.success && result.stdout.trim() === "ok",
        message: result.success ? "进程沙箱运行正常" : `健康检查失败: ${result.stderr}`,
      };
    } catch (err) {
      return {
        healthy: false,
        message: `健康检查异常: ${err instanceof Error ? err.message : String(err)}`,
      };
    }
  }

  getType() {
    return "process" as const;
  }

  async cleanup() {
  }
}
