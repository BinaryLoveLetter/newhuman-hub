import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";

/**
 * Lazy stub client used only when env vars are missing during build-time
 * pre-rendering of client components. Component effects only run in the
 * browser, so static HTML generation never actually invokes these methods.
 * In the browser, env vars must be present — the throw branch handles that.
 */
function createStubClient() {
  const handler: ProxyHandler<object> = {
    get(_target, prop) {
      if (prop === "then") return undefined; // not a thenable
      return new Proxy(() => new Proxy({}, handler), handler);
    },
  };
  return new Proxy({}, handler) as ReturnType<typeof createBrowserClient<Database>>;
}

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !key) {
    // During SSR/build-time pre-rendering of client components, returning
    // a stub keeps static HTML generation working. In the browser, env vars
    // are bundled at build time and must be present — fail loudly there.
    if (typeof window === "undefined") {
      return createStubClient();
    }
    throw new Error("Supabase 环境变量未配置");
  }

  return createBrowserClient<Database>(url, key);
}
