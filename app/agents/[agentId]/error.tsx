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
      title="Agent 加载失败"
      description="无法加载该 Agent 的信息，请确认 Agent 是否存在"
    />
  );
}
