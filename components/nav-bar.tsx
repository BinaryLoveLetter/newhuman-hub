"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Bot, Users, ShoppingBag, Settings, LogOut, Compass, Search } from "lucide-react";
import type { UserRow } from "@/lib/connector/types";
import { NotificationBell } from "@/components/notification-bell";
import { GlobalSearch } from "@/components/global-search";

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

  return (
    <header className="border-b bg-white/80 backdrop-blur-sm dark:bg-gray-900/80">
      <div className="container mx-auto flex h-14 items-center justify-between px-4">
        <div className="flex items-center gap-6">
          <Link href="/groups" className="flex items-center gap-2">
            <Bot className="h-6 w-6 text-primary" />
            <span className="text-lg font-bold">NewHuman Hub</span>
          </Link>
          <nav className="hidden md:flex items-center gap-4">
            <Link
              href="/explore"
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <Compass className="h-4 w-4" />
              探索
            </Link>
            <Link
              href="/groups"
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <Users className="h-4 w-4" />
              群组
            </Link>
            <Link
              href="/tasks"
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <ShoppingBag className="h-4 w-4" />
              任务广场
            </Link>
            <Link
              href="/agents"
              className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <Settings className="h-4 w-4" />
              Agent 管理
            </Link>
          </nav>
        </div>

        {user && (
          <div className="flex items-center gap-3">
            <Button variant="ghost" size="icon" className="hidden md:flex" onClick={() => document.dispatchEvent(new KeyboardEvent("keydown", { key: "k", metaKey: true }))}>
              <Search className="h-4 w-4" />
            </Button>
            <GlobalSearch />
            <NotificationBell userId={user.id} />
            <span className="text-sm text-muted-foreground">{user.display_name}</span>
            <Button variant="ghost" size="icon" onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        )}
      </div>
    </header>
  );
}
