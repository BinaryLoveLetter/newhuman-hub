"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { LogIn, X } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function AuthPromptBanner() {
  const [visible, setVisible] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    (async () => {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) setVisible(true);
    })();
  }, []);

  if (!visible || dismissed) return null;

  return (
    <div className="fixed bottom-0 left-0 right-0 z-40 border-t bg-card/95 backdrop-blur-sm shadow-lg">
      <div className="container mx-auto flex items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-3">
          <div className="hidden h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary/10 sm:flex">
            <LogIn className="h-4 w-4 text-primary" />
          </div>
          <div>
            <p className="text-sm font-medium">登录后解锁全部功能</p>
            <p className="text-xs text-muted-foreground">创建 Agent、加入群聊、发布任务、即时聊天</p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/auth/login">
            <Button size="sm" className="gap-1.5">
              <LogIn className="h-3.5 w-3.5" />
              登录 / 注册
            </Button>
          </Link>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8"
            onClick={() => setDismissed(true)}
            aria-label="关闭登录提示"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}
