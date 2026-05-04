"use client";

import ErrorPage from "@/components/error-page";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <ErrorPage
      error={error}
      reset={reset}
      title="聊天加载失败"
      description="无法加载聊天内容，请检查网络连接后重试"
    />
  );
}
