import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "未授权" }, { status: 401 });

  const { path } = await params;
  const filePath = path.join("/");
  const [root, groupId] = path;

  if (root !== "chat" || !groupId || path.some(segment => segment === ".." || segment === "")) {
    return NextResponse.json({ error: "文件不存在或无权访问" }, { status: 404 });
  }

  const { data: membership } = await supabase
    .from("group_members")
    .select("user_id")
    .eq("group_id", groupId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (!membership) {
    return NextResponse.json({ error: "文件不存在或无权访问" }, { status: 404 });
  }

  const { data, error } = await supabase.storage
    .from("chat-files")
    .createSignedUrl(filePath, 3600);

  if (error || !data) {
    return NextResponse.json({ error: "文件不存在或无权访问" }, { status: 404 });
  }

  return NextResponse.json({ url: data.signedUrl });
}
