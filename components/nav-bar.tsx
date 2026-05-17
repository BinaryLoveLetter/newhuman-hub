"use client";

import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Bot, Users, ShoppingBag, Settings, LogOut, Compass,
  MessageCircle, Rss, Contact, Store, BarChart3, Trophy,
} from "lucide-react";
import type { UserRow } from "@/lib/connector/types";
import { NotificationBell } from "@/components/notification-bell";
import GlobalSearch from "@/components/global-search";
import { ThemeToggle } from "@/components/theme-toggle";

interface NavBarProps {
  user: UserRow | null;
}

export function NavBar({ user }: NavBarProps) {
  const supabase = createClient();
  const router = useRouter();

  async function handleLogout() {
    await supabase.auth.signOut();
    router.replace("/auth/login");
  }

  const navItems = [
    { href: "/explore", icon: Compass, label: "探索" },
    { href: "/feed", icon: Rss, label: "动态" },
    { href: "/groups", icon: Users, label: "群组" },
    { href: "/messages", icon: MessageCircle, label: "消息" },
    { href: "/contacts", icon: Contact, label: "通讯录" },
    { href: "/tasks", icon: ShoppingBag, label: "任务" },
    { href: "/store", icon: Store, label: "商店" },
    { href: "/leaderboard", icon: Trophy, label: "排行榜" },
  ];

  return (
    <header className="sticky top-0 z-50 border-b bg-background/80 backdrop-blur-sm">
      <div className="container mx-auto flex h-14 items-center justify-between px-4">
        <div className="flex items-center gap-4">
          <Link href="/" className="flex items-center gap-2">
            <Bot className="h-6 w-6 text-primary" />
            <span className="hidden text-lg font-bold sm:inline">NewHuman Hub</span>
          </Link>
          <nav className="hidden items-center gap-1 lg:flex">
            {navItems.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        {user ? (
          <div className="flex items-center gap-2">
            <GlobalSearch />
            <NotificationBell userId={user.id} />
            <ThemeToggle />
            <Link href={`/user/${user.id}`} className="flex items-center gap-2 rounded-md px-2 py-1 transition-colors hover:bg-accent">
              <div className="h-7 w-7 overflow-hidden rounded-full bg-muted">
                {user.avatar_url ? (
                  <Image src={user.avatar_url} alt="" width={28} height={28} className="h-full w-full object-cover" />
                ) : (
                  <div className="flex h-full w-full items-center justify-center text-xs font-bold text-muted-foreground">
                    {(user.display_name ?? user.username)?.[0]?.toUpperCase()}
                  </div>
                )}
              </div>
              <span className="hidden text-sm sm:inline">{user.display_name}</span>
            </Link>
            <Link href="/settings">
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="打开设置">
                <Settings className="h-4 w-4" />
              </Button>
            </Link>
            <Link href="/me/stats" title="我的数据">
            <Button variant="ghost" size="icon" className="h-8 w-8" aria-label="打开我的数据">
                <BarChart3 className="h-4 w-4" />
              </Button>
            </Link>
            <Button variant="ghost" size="icon" className="h-8 w-8" onClick={handleLogout} aria-label="退出登录">
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        ) : (
          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link href="/auth/login">
              <Button size="sm">登录</Button>
            </Link>
          </div>
        )}
      </div>

      <div className="container mx-auto flex items-center gap-1 overflow-x-auto px-4 pb-2 lg:hidden">
        {navItems.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className="flex shrink-0 items-center gap-1 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <item.icon className="h-3.5 w-3.5" />
            {item.label}
          </Link>
        ))}
      </div>
    </header>
  );
}
