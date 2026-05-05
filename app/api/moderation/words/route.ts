import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";
import { insertData } from "@/lib/supabase/typed-client";
import { invalidateWordCache } from "@/lib/moderation/content-filter";

export async function GET(request: NextRequest) {
  try {
    const supabase = await createClient();
    const adminCheck = await requireAdmin(request, "readonly");
    if (!adminCheck.isAdmin && adminCheck.error) {
      return adminCheck.error;
    }

    const { data: words, error } = await supabase
      .from("sensitive_words")
      .select("id, word, category, severity, action, replacement, created_at")
      .order("category", { ascending: true });

    if (error) {
      return NextResponse.json({ error: "获取敏感词列表失败" }, { status: 500 });
    }

    return NextResponse.json({ words });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    const adminCheck = await requireAdmin(request, "admin");
    if (!adminCheck.isAdmin && adminCheck.error) {
      return adminCheck.error;
    }

    let body: Record<string, unknown>;
    try { body = await request.json(); } catch { return NextResponse.json({ error: "请求体格式错误" }, { status: 400 }); }

    const { word, category, severity, action, replacement } = body as {
      word?: string;
      category?: string;
      severity?: string;
      action?: string;
      replacement?: string;
    };

    if (!word || !category || !severity || !action) {
      return NextResponse.json({ error: "缺少必要字段" }, { status: 400 });
    }

    const trimmedWord = word.toLowerCase().trim();
    if (trimmedWord.length === 0 || trimmedWord.length > 50) {
      return NextResponse.json({ error: "敏感词长度需在1-50字符之间" }, { status: 400 });
    }

    const validCategories = ["profanity", "violence", "politics", "pornography", "fraud", "discrimination", "other"];
    const validSeverities = ["low", "medium", "high"];
    const validActions = ["flag", "block", "replace"];

    if (!validCategories.includes(category)) return NextResponse.json({ error: "无效的分类" }, { status: 400 });
    if (!validSeverities.includes(severity)) return NextResponse.json({ error: "无效的严重级别" }, { status: 400 });
    if (!validActions.includes(action)) return NextResponse.json({ error: "无效的处理方式" }, { status: 400 });

    const { error } = await supabase
      .from("sensitive_words")
      .insert(insertData("sensitive_words", {
        word: trimmedWord,
        category,
        severity,
        action,
        replacement: (replacement ?? "***").slice(0, 20),
      }));

    if (error) {
      if (error.code === "23505") {
        return NextResponse.json({ error: "该敏感词已存在" }, { status: 409 });
      }
      return NextResponse.json({ error: "添加敏感词失败" }, { status: 500 });
    }

    invalidateWordCache();
    return NextResponse.json({ message: "敏感词已添加" }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const supabase = await createClient();
    const adminCheck = await requireAdmin(request, "admin");
    if (!adminCheck.isAdmin && adminCheck.error) {
      return adminCheck.error;
    }

    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) return NextResponse.json({ error: "缺少敏感词ID" }, { status: 400 });

    const { error } = await supabase
      .from("sensitive_words")
      .delete()
      .eq("id", id);

    if (error) {
      return NextResponse.json({ error: "删除敏感词失败" }, { status: 500 });
    }

    invalidateWordCache();
    return NextResponse.json({ message: "敏感词已删除" });
  } catch {
    return NextResponse.json({ error: "服务器内部错误" }, { status: 500 });
  }
}
