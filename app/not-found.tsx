import Link from "next/link";
import { Home, Search } from "lucide-react";

export default function NotFound() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-6 bg-background p-8">
      <div className="text-8xl font-bold text-muted-foreground/20">404</div>
      <div className="text-center">
        <h1 className="text-2xl font-bold text-foreground">页面未找到</h1>
        <p className="mt-2 text-muted-foreground">
          你访问的页面不存在或已被移除
        </p>
      </div>
      <div className="flex gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-lg bg-primary px-6 py-3 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
        >
          <Home className="h-4 w-4" />
          返回首页
        </Link>
        <Link
          href="/search"
          className="inline-flex items-center gap-2 rounded-lg border border-border px-6 py-3 text-sm font-medium text-foreground transition-colors hover:bg-accent"
        >
          <Search className="h-4 w-4" />
          搜索内容
        </Link>
      </div>
    </div>
  );
}
