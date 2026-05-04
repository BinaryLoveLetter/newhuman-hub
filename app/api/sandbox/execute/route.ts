// ============================================================
// 沙箱执行 API —— 在隔离环境中执行代码
// POST: 提交代码到沙箱执行，返回结果
// ============================================================

import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { SandboxFactory } from "@/lib/runtime/sandbox-factory";
import { checkSandboxHealth } from "@/lib/runtime/sandbox-factory";
import { SUPPORTED_LANGUAGES } from "@/lib/runtime/types";
import type { SandboxResourceLimits } from "@/lib/runtime/types";
import { DEFAULT_RESOURCE_LIMITS } from "@/lib/runtime/types";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "未授权" }, { status: 401 });
  }

  const rl = await enforceRateLimit(request, "sandbox", user.id);
  if (rl) return rl;

  let body: {
    code?: string;
    language?: string;
    limits?: Partial<SandboxResourceLimits>;
    sandboxType?: "process" | "docker";
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "请求体格式错误" }, { status: 400 });
  }

  if (!body.code) {
    return NextResponse.json({ error: "缺少代码" }, { status: 400 });
  }

  const language = body.language ?? "javascript";
  if (!SUPPORTED_LANGUAGES.includes(language as (typeof SUPPORTED_LANGUAGES)[number])) {
    return NextResponse.json(
      { error: `不支持的语言: ${language}，支持: ${SUPPORTED_LANGUAGES.join(", ")}` },
      { status: 400 }
    );
  }

  const limits = { ...DEFAULT_RESOURCE_LIMITS, ...body.limits };
  if (limits.maxTimeoutMs > 60000) {
    return NextResponse.json({ error: "最大超时不能超过 60 秒" }, { status: 400 });
  }

  if (limits.maxMemoryMb > 1024) {
    return NextResponse.json({ error: "最大内存不能超过 1024 MB" }, { status: 400 });
  }

  try {
    const sandbox = SandboxFactory.create({
      type: body.sandboxType,
      limits,
    });

    const result = await sandbox.execute(body.code, language);

    return NextResponse.json({
      result: {
        success: result.success,
        stdout: result.stdout,
        stderr: result.stderr,
        exitCode: result.exitCode,
        durationMs: result.durationMs,
        memoryUsedMb: result.memoryUsedMb,
        timedOut: result.timedOut,
      },
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "沙箱执行失败" },
      { status: 500 }
    );
  }
}

export async function GET() {
  const health = await checkSandboxHealth();

  return NextResponse.json({
    health,
    supportedLanguages: SUPPORTED_LANGUAGES,
    defaultLimits: DEFAULT_RESOURCE_LIMITS,
  });
}
