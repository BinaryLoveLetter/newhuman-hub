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
      title="管理后台出错"
      description="管理页面加载失败，请稍后重试"
    />
  );
}
