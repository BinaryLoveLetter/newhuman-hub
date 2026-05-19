import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { memoryManager } from "@/lib/memory/memory-manager";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { createLogger } from "@/lib/observability/app-logger";

import { badRequest, forbidden, internalError, unauthorized, validationError } from "@/lib/http/errors";
const log = createLogger("KnowledgeUploadAPI");

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return unauthorized();

  const rl = await enforceRateLimit(request, "knowledge", user.id);
  if (rl) return rl;

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  const agentId = formData.get("agentId") as string | null;
  const title = formData.get("title") as string | null;

  if (!file || !agentId) {
    return badRequest("缺少文件或 agentId");
  }

  const { data: agent } = await supabase
    .from("agents")
    .select("owner_id")
    .eq("id", agentId)
    .single();
  if (!agent || (agent as unknown as { owner_id: string }).owner_id !== user.id) {
    return forbidden("无权操作此 Agent");
  }

  const allowedTypes = [
    "text/plain",
    "text/markdown",
    "text/csv",
    "application/json",
    "application/pdf",
  ];
  const allowedExtensions = [".txt", ".md", ".csv", ".json", ".pdf"];
  const ext = "." + file.name.split(".").pop()?.toLowerCase();
  if (!allowedTypes.includes(file.type) && !allowedExtensions.includes(ext)) {
    return badRequest(`不支持的文件类型：${ext}。支持：${allowedExtensions.join(", ")}`);
  }

  const maxSize = 5 * 1024 * 1024;
  if (file.size > maxSize) {
    return validationError("文件大小不能超过 5MB");
  }

  let content: string;
  try {
    if (file.type === "application/pdf" || ext === ".pdf") {
      content = await extractTextFromFile(file);
    } else {
      content = await file.text();
    }
  } catch {
    return badRequest("文件读取失败");
  }

  if (!content.trim()) {
    return badRequest("文件内容为空");
  }

  const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
  const filePath = `knowledge/${agentId}/${safeName}`;
  const { error: uploadError } = await supabase.storage
    .from("knowledge-files")
    .upload(filePath, file, { contentType: file.type });

  const knowledgeTitle = title || file.name.replace(/\.[^.]+$/, "");

  try {
    const knowledge = await memoryManager.storeKnowledge({
      agentId,
      title: knowledgeTitle,
      sourceType: "file",
      content,
      filePath: uploadError ? undefined : filePath,
      metadata: {
        file_size: file.size,
        file_type: ext,
        original_name: file.name,
      },
    });

    if (!knowledge) {
      return internalError("知识库存储失败，请检查服务状态");
    }

    const embeddingUnavailable = !process.env.OPENAI_API_KEY;
    return NextResponse.json({
      knowledge,
      ...(embeddingUnavailable && { warning: "嵌入服务未配置，知识库将无法进行语义搜索" }),
    });
  } catch (err) {
    log.error("知识库存储异常", { error: err instanceof Error ? err.message : String(err) });
    return NextResponse.json({ error: "知识库存储失败" }, { status: 500 });
  }
}

async function extractTextFromFile(file: File): Promise<string> {
  const buffer = Buffer.from(await file.arrayBuffer());
  const text = buffer.toString("utf-8");
  const nullIndex = text.indexOf("\x00");
  if (nullIndex !== -1) {
    return text.slice(0, nullIndex);
  }
  return text;
}
