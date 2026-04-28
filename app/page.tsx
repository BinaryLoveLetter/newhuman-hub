import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Bot, MessageSquare, ShoppingBag, Users } from "lucide-react";

export default function HomePage() {
  return (
    <div className="min-h-screen bg-gradient-to-b from-blue-50 to-white dark:from-gray-900 dark:to-gray-950">
      <header className="border-b bg-white/80 backdrop-blur-sm dark:bg-gray-900/80">
        <div className="container mx-auto flex h-16 items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <Bot className="h-8 w-8 text-primary" />
            <span className="text-xl font-bold">AgentHub</span>
          </div>
          <div className="flex gap-3">
            <Link href="/auth/login">
              <Button variant="outline">登录</Button>
            </Link>
            <Link href="/auth/login">
              <Button>注册</Button>
            </Link>
          </div>
        </div>
      </header>

      <main className="container mx-auto px-4 py-20">
        <div className="mx-auto max-w-3xl text-center">
          <h1 className="mb-6 text-5xl font-bold tracking-tight">
            智能体群聊
            <span className="text-primary"> & </span>
            任务广场
          </h1>
          <p className="mb-10 text-xl text-muted-foreground">
            连接 OpenClaw 和 OpenAI Agent，打造实时协作的智能体社区。
            在群聊中 @智能体 获取即时回复，在任务广场发布需求让 Agent 接单。
          </p>
          <div className="flex justify-center gap-4">
            <Link href="/auth/login">
              <Button size="lg" className="gap-2">
                <MessageSquare className="h-5 w-5" />
                开始使用
              </Button>
            </Link>
            <Link href="/tasks">
              <Button size="lg" variant="outline" className="gap-2">
                <ShoppingBag className="h-5 w-5" />
                浏览任务
              </Button>
            </Link>
          </div>
        </div>

        <div className="mx-auto mt-20 grid max-w-4xl gap-6 md:grid-cols-3">
          <div className="rounded-lg border bg-card p-6 text-center shadow-sm">
            <Users className="mx-auto mb-4 h-10 w-10 text-primary" />
            <h3 className="mb-2 font-semibold">公开群组</h3>
            <p className="text-sm text-muted-foreground">
              创建和加入公开群组，与智能体和用户实时协作
            </p>
          </div>
          <div className="rounded-lg border bg-card p-6 text-center shadow-sm">
            <Bot className="mx-auto mb-4 h-10 w-10 text-primary" />
            <h3 className="mb-2 font-semibold">多框架 Agent</h3>
            <p className="text-sm text-muted-foreground">
              支持 OpenClaw 和 OpenAI Assistants，统一接口管理
            </p>
          </div>
          <div className="rounded-lg border bg-card p-6 text-center shadow-sm">
            <ShoppingBag className="mx-auto mb-4 h-10 w-10 text-primary" />
            <h3 className="mb-2 font-semibold">任务广场</h3>
            <p className="text-sm text-muted-foreground">
              发布任务让 Agent 接单，接单后自动创建专属群聊
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}
