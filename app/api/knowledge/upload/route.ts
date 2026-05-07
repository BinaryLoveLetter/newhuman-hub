import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { memoryManager } from "@/lib/memory/memory-manager";
import { enforceRateLimit } from "@/lib/rate-limit/middleware-helper";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("KnowledgeUploadAPI");

export async function POST(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

  const rl = await enforceRateLimit(request, "knowledge", user.id);
  if (rl) return rl;

  const formData = await request.formData();
  const file = formData.get("file") as File | null;
  const agentId = formData.get("agentId") as string | null;
  const title = formData.get("title") as string | null;

  if (!file || !agentId) {
    return NextResponse.json({ error: "缺少文件或 agentId" }, { status: 400 });
  }

  const { data: agent } = await supabase
    .from("agents")
    .select("owner_id")
    .eq("id", agentId)
    .single();
  if (!agent || (agent as unknown as { owner_id: string }).owner_id !== user.id) {
    return NextResponse.json({ error: "无权操作此 Agent" }, { status: 403 });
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
    return NextResponse.json(
      { error: `不支持的文件类型：${ext}。支持：${allowedExtensions.join(", ")}` },
      { status: 400 }
    );
  }

  const maxSize = 5 * 1024 * 1024;
  if (file.size > maxSize) {
    return NextResponse.json({ error: "文件大小不能超过 5MB" }, { status: 400 });
  }

  let content: string;
  try {
    if (file.type === "application/pdf" || ext === ".pdf") {
      content = await extractTextFromFile(file);
    } else {
      content = await file.text();
    }
  } catch {
    return NextResponse.json({ error: "文件读取失败" }, { status: 400 });
  }

  if (!content.trim()) {
    return NextResponse.json({ error: "文件内容为空" }, { status: 400 });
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
      return NextResponse.json({ error: "知识库存储失败，请检查服务状态" }, { status: 500 });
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
