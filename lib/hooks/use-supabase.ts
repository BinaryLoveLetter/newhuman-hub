// ============================================================
// 自定义 Hook：延迟创建 Supabase 客户端
// 避免在 SSR/构建时因缺少环境变量而报错
// ============================================================

import { useRef, useCallback } from "react";
import { createClient } from "@/lib/supabase/client";

export function useSupabase() {
  const clientRef = useRef<ReturnType<typeof createClient> | null>(null);

  const getClient = useCallback(() => {
    if (!clientRef.current) {
      clientRef.current = createClient();
    }
    return clientRef.current;
  }, []);

  return getClient;
}
