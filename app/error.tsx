"use client";

import { useEffect } from "react";
import * as Sentry from "@sentry/nextjs";
import { AlertTriangle, RefreshCw } from "lucide-react";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    Sentry.captureException(error);
    if (process.env.NODE_ENV === "development") {
      // eslint-disable-next-line no-console
      console.error("全局错误:", error);
    }
  }, [error]);

  return (
    <html lang="zh-CN">
      <body>
        <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-8">
          <div className="flex h-20 w-20 items-center justify-center rounded-full bg-destructive/10">
            <AlertTriangle className="h-10 w-10 text-destructive" />
          </div>
          <div className="text-center">
            <h1 className="text-2xl font-bold text-foreground">出了点问题</h1>
            <p className="mt-2 text-muted-foreground">
              应用遇到了意外错误，请尝试刷新页面
            </p>
            {error.digest && (
              <p className="mt-1 text-xs text-muted-foreground/60">
                错误编号：{error.digest}
              </p>
            )}
          </div>
          <button
            onClick={reset}
            className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <RefreshCw className="h-4 w-4" />
            重试
          </button>
        </div>
      </body>
    </html>
  );
}
