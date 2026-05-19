import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/middleware/admin-auth";

import { errorResponse, internalError, validationError } from "@/lib/http/errors";
export async function POST(request: NextRequest) {
  const adminCheck = await requireAdmin(request, "admin");
  if (!adminCheck.isAdmin && adminCheck.error) {
    return adminCheck.error;
  }

  let body: { email?: string; password?: string; username?: string; displayName?: string };
  try {
    body = await request.json();
  } catch {
    return validationError("请求体格式错误");
  }

  const { email, password, username, displayName } = body;

  if (!email || !password) {
    return validationError("缺少 email 或 password");
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceKey) {
    return internalError("Supabase 环境变量未配置");
  }

  try {
    const listRes = await fetch(
      `${url}/auth/v1/admin/users?email=${encodeURIComponent(email)}`,
      {
        headers: {
          apikey: serviceKey,
          Authorization: `Bearer ${serviceKey}`,
        },
      }
    );

    if (listRes.ok) {
      const listData = await listRes.json();
      const existingUsers = listData.users || [];
      for (const u of existingUsers) {
        await fetch(`${url}/auth/v1/admin/users/${u.id}`, {
          method: "DELETE",
          headers: {
            apikey: serviceKey,
            Authorization: `Bearer ${serviceKey}`,
          },
        });
      }
    }

    const res = await fetch(`${url}/auth/v1/admin/users`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: serviceKey,
        Authorization: `Bearer ${serviceKey}`,
      },
      body: JSON.stringify({
        email,
        password,
        email_confirm: true,
        user_metadata: {
          username: username || "admin",
          display_name: displayName || "管理员",
        },
      }),
    });

    if (!res.ok) {
      return errorResponse("创建用户失败", res.status, "BAD_REQUEST");
    }

    return NextResponse.json({ success: true });
  } catch {
    return NextResponse.json(
      { error: "创建用户失败" },
      { status: 500 }
    );
  }
}
