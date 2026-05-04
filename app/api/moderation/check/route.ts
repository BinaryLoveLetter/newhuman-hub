import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { moderateContent, getSensitiveWords, getModerationSummary } from "@/lib/moderation/content-filter";
import { insertData } from "@/lib/supabase/typed-client";

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { content, contentType, contentId } = body as {
      content?: string;
      contentType?: string;
      contentId?: string;
    };

    if (!content) return NextResponse.json({ error: "缺少内容" }, { status: 400 });

    const validTypes = ["message", "post", "comment", "agent_description"];
    if (!contentType || !validTypes.includes(contentType)) {
      return NextResponse.json({ error: "无效的内容类型" }, { status: 400 });
    }

    const words = await getSensitiveWords(async () => {
      const { data } = await supabase
        .from("sensitive_words")
        .select("word, category, severity, action, replacement");
      return (data ?? []) as Array<{ word: string; category: string; severity: string; action: string; replacement: string }>;
    });

    const result = moderateContent(content, words);

    if (contentId) {
      await supabase.from("content_moderations").insert(insertData("content_moderations", {
        content_type: contentType,
        content_id: contentId,
        user_id: user.id,
        original_content: content,
        filtered_content: result.filteredContent,
        matched_words: result.matchedWords,
        action_taken: result.action,
      }));
    }

    return NextResponse.json({
      isClean: result.isClean,
      action: result.action,
      filteredContent: result.filteredContent,
      matchedWords: result.matchedWords,
      summary: getModerationSummary(result),
    });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
