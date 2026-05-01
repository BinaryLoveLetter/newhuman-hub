"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { MessageCircle, Compass, Users, Rss, User } from "lucide-react";

const tabs = [
  { href: "/messages", label: "消息", icon: MessageCircle },
  { href: "/explore", label: "探索", icon: Compass },
  { href: "/groups", label: "群组", icon: Users },
  { href: "/feed", label: "动态", icon: Rss },
  { href: "/settings", label: "我的", icon: User },
];

export function MobileNav() {
  const pathname = usePathname();

  function isActive(href: string) {
    if (href === "/groups") return pathname === "/groups" || pathname.startsWith("/groups/");
    return pathname.startsWith(href);
  }

  return (
    <nav className="fixed bottom-0 left-0 right-0 z-50 border-t bg-white/95 backdrop-blur-sm dark:bg-gray-900/95 md:hidden safe-area-bottom">
      <div className="flex items-center justify-around h-14">
        {tabs.map(tab => {
          const active = isActive(tab.href);
          return (
            <Link
              key={tab.href}
              href={tab.href}
              className={`flex flex-col items-center justify-center gap-0.5 flex-1 h-full transition-colors ${
                active ? "text-primary" : "text-muted-foreground"
              }`}
            >
              <tab.icon className="h-5 w-5" />
              <span className="text-[10px]">{tab.label}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
