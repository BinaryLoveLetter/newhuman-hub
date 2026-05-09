"use client";

import { useTheme } from "next-themes";
import { useEffect, useState } from "react";
import { Moon, Sun, Monitor } from "lucide-react";

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return (
      <button
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-border"
        aria-label="切换主题"
      >
        <Sun className="h-4 w-4" />
      </button>
    );
  }

  const themes = [
    { value: "light", icon: Sun, label: "浅色" },
    { value: "dark", icon: Moon, label: "深色" },
    { value: "system", icon: Monitor, label: "系统" },
  ];

  const current = themes.find((t) => t.value === theme) ?? themes[2];

  return (
    <button
      onClick={() => {
        const idx = themes.findIndex((t) => t.value === theme);
        const next = themes[(idx + 1) % themes.length];
        setTheme(next.value);
      }}
      className="flex h-9 w-9 items-center justify-center rounded-lg border border-border transition-colors hover:bg-accent"
      aria-label={`切换主题，当前为${current.label}`}
      title={`当前：${current.label}，点击切换`}
    >
      <current.icon className="h-4 w-4" />
    </button>
  );
}
