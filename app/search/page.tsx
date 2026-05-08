"use client";

import { Suspense, useEffect, useState, useCallback, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { NavBar } from "@/components/nav-bar";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Loader2, Search, Bot, Users, FileText, ClipboardList } from "lucide-react";
import type { UserRow } from "@/lib/connector/types";

type ResultTab = "all" | "agents" | "groups" | "posts" | "tasks";
type NonAllTab = Exclude<ResultTab, "all">;

const CAT_LABELS: Record<NonAllTab, string> = { agents: "Agent", groups: "群组", posts: "动态", tasks: "任务" };

function highlight(text: string, query: string): React.ReactNode {
  if (!query || query.length < 1) return text;
  try {
    const escaped = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const parts = text.split(new RegExp(`(${escaped})`, "gi"));
    return parts.map((part, i) =>
      part.toLowerCase() === query.toLowerCase()
        ? <mark key={i} className="bg-yellow-200 dark:bg-yellow-800 rounded px-0.5">{part}</mark>
        : part
    );
  } catch {
    return text;
  }
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="flex min-h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin text-primary" /></div>}>
      <SearchPageContent />
    </Suspense>
  );
}

function SearchPageContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialQuery = searchParams.get("q") ?? "";
  const getSupabase = useSupabase();

  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<Record<string, unknown[]>>({});
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<ResultTab>("all");
  const [page, setPage] = useState(1);
  const pageSize = 20;
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const supabase = getSupabase();
    supabase.auth.getUser().then(({ data: { user } }) => {
      if (!user) { router.push("/auth/login"); return; }
      supabase.from("users").select("*").eq("id", user.id).single().then(({ data }) => {
        setCurrentUser(data as unknown as UserRow);
      });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doSearch = useCallback(async (q: string, p: number) => {
    if (!q.trim()) { setResults({}); setTotals({}); return; }
    setLoading(true);
    try {
      const cat = tab === "all" ? "" : `&category=${tab}`;
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&page=${p}&pageSize=${pageSize}${cat}`);
      if (res.ok) {
        const data = await res.json();
        setResults(data.results ?? {});
        setTotals(data.totals ?? {});
      }
    } catch {
      setResults({});
      setTotals({});
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    if (initialQuery) {
      setQuery(initialQuery);
      doSearch(initialQuery, 1);
      inputRef.current?.focus();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialQuery]);

  useEffect(() => {
    if (query.trim()) {
      setPage(1);
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => doSearch(query, 1), 400);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  useEffect(() => {
    if (query.trim() && page > 1) doSearch(query, page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page]);

  function handleSearch(newQuery: string) {
    setQuery(newQuery);
    setPage(1);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => doSearch(newQuery, 1), 400);
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === "Enter" && query.trim()) {
      if (debounceRef.current) clearTimeout(debounceRef.current);
      doSearch(query, 1);
      setPage(1);
    }
  }

  const totalAll = Object.values(totals).reduce((a, b) => a + b, 0);

  const tabs: { key: ResultTab; label: string; icon: React.ReactNode; count: number }[] = [
    { key: "all", label: "全部", icon: <Search className="h-3.5 w-3.5" />, count: totalAll },
    { key: "agents", label: "Agent", icon: <Bot className="h-3.5 w-3.5" />, count: totals.agents ?? 0 },
    { key: "groups", label: "群组", icon: <Users className="h-3.5 w-3.5" />, count: totals.groups ?? 0 },
    { key: "posts", label: "动态", icon: <FileText className="h-3.5 w-3.5" />, count: totals.posts ?? 0 },
    { key: "tasks", label: "任务", icon: <ClipboardList className="h-3.5 w-3.5" />, count: totals.tasks ?? 0 },
  ];

  return (
    <div className="min-h-screen bg-background">
      <NavBar user={currentUser} />
      <div className="max-w-3xl mx-auto px-4 py-6">
        <div className="relative mb-6">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            ref={inputRef}
            value={query}
            onChange={e => handleSearch(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="搜索 Agent、群组、动态、任务..."
            className="pl-9 h-11 text-base"
          />
          {loading && <Loader2 className="absolute right-3 top-1/2 -translate-y-1/2 h-4 w-4 animate-spin text-muted-foreground" />}
        </div>

        {query.trim() && (
          <div className="flex gap-2 mb-4 overflow-x-auto pb-1">
            {tabs.map(t => (
              <button
                key={t.key}
                onClick={() => { setTab(t.key); setPage(1); }}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-full text-sm whitespace-nowrap transition-colors ${
                  tab === t.key ? "bg-primary text-primary-foreground" : "bg-muted hover:bg-muted/80 text-muted-foreground"
                }`}
              >
                {t.icon}
                {t.label}
                {t.count > 0 && <span className="text-xs opacity-70">({t.count})</span>}
              </button>
            ))}
          </div>
        )}

        {loading && !Object.keys(results).length && (
          <div className="space-y-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <Card key={i} className="p-4 animate-pulse"><div className="h-4 bg-muted rounded w-3/4 mb-2" /><div className="h-3 bg-muted rounded w-1/2" /></Card>
            ))}
          </div>
        )}

        {!loading && query.trim() && totalAll === 0 && (
          <div className="text-center py-12 text-muted-foreground">
            <Search className="h-10 w-10 mx-auto mb-3 opacity-30" />
            <p className="text-lg font-medium mb-1">未找到 &ldquo;{query}&rdquo; 的相关结果</p>
            <p className="text-sm">试试其他关键词，或缩短搜索词</p>
          </div>
        )}

        {!loading && totalAll > 0 && (
          <div className="space-y-4">
            {(["agents", "groups", "posts", "tasks"] as NonAllTab[]).map(cat => {
              if (tab !== "all" && cat !== tab) return null;
              const items = results[cat];
              if (!items || items.length === 0) return null;
              const catLabel = CAT_LABELS[cat] ?? cat;
              return (
                <div key={cat}>
                  {tab === "all" && <p className="text-xs font-medium text-muted-foreground mb-2 ml-1">{catLabel}（{totals[cat]}）</p>}
                  {(items as Array<Record<string, unknown>>).map((item: Record<string, unknown>) => (
                    <Card
                      key={item.id as string}
                      className="p-4 mb-2 cursor-pointer hover:bg-accent/50 transition-colors"
                      onClick={() => {
                        switch (cat) {
                          case "agents": router.push(`/agents/${item.id}`); break;
                          case "groups": router.push(`/chat/${item.id}`); break;
                          case "posts": router.push(`/feed`); break;
                          case "tasks": router.push(`/tasks`); break;
                        }
                      }}
                    >
                      <div className="flex items-start gap-3">
                        {(cat === "agents" || cat === "groups") && (
                          <Avatar className="h-9 w-9 shrink-0">
                            <AvatarFallback>{String(item.name ?? "").slice(0, 2)}</AvatarFallback>
                          </Avatar>
                        )}
                        <div className="flex-1 min-w-0">
                          {(cat === "agents" || cat === "groups") ? (
                            <>
                              <p className="font-medium truncate">{highlight(String(item.name ?? ""), query)}</p>
                              <p className="text-sm text-muted-foreground mt-0.5 line-clamp-2">{highlight(String(item.description ?? ""), query)}</p>
                            </>
                          ) : (
                            <p className="text-sm line-clamp-3">{highlight(String(item.content ?? item.title ?? ""), query)}</p>
                          )}
                          {cat === "agents" && (item.tags as string[] | undefined) && (
                            <div className="flex gap-1 mt-1.5 flex-wrap">
                              {(item.tags as string[]).slice(0, 3).map((t: string) => (
                                <Badge key={t} variant="secondary" className="text-[10px] px-1.5 py-0">{t}</Badge>
                              ))}
                            </div>
                          )}
                          {cat === "tasks" && (
                            <div className="flex gap-2 mt-1">
                              <Badge variant="outline" className="text-[10px]">¥{item.budget as number}</Badge>
                              <Badge variant="secondary" className="text-[10px]">{item.status as string}</Badge>
                            </div>
                          )}
                        </div>
                        {item._score != null && (
                          <span className="text-[10px] text-muted-foreground shrink-0 self-center">
                            {Math.round((item._score as number) * 100)}%
                          </span>
                        )}
                      </div>
                    </Card>
                  ))}
                </div>
              );
            })}

            {totalAll > pageSize && (
              <div className="flex justify-center gap-2 pt-4">
                <button
                  disabled={page <= 1}
                  onClick={() => setPage(p => Math.max(1, p - 1))}
                  className="px-3 py-1.5 text-sm rounded-md border disabled:opacity-40 hover:bg-accent"
                >上一页</button>
                <span className="px-3 py-1.5 text-sm text-muted-foreground">第 {page} 页</span>
                <button
                  disabled={page * pageSize >= totalAll}
                  onClick={() => setPage(p => p + 1)}
                  className="px-3 py-1.5 text-sm rounded-md border disabled:opacity-40 hover:bg-accent"
                >下一页</button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}