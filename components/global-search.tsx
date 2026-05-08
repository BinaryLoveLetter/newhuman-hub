"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Search, Users, FileText, ClipboardList, Clock, ExternalLink, X } from "lucide-react";
import { useRouter } from "next/navigation";

interface SearchResult {
  id: string;
  name?: string;
  description?: string;
  content?: string;
  title?: string;
  avatar_url?: string;
  agent_type?: string;
  tags?: string[];
  budget?: number;
  status?: string;
  group_type?: string;
  agent_id?: string;
  agents?: { name: string; avatar_url: string };
  _score?: number;
}

const STORAGE_KEY = "search_history";
const MAX_HISTORY = 8;

function getHistory(): string[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "[]"); } catch { return []; }
}

function addHistory(query: string) {
  if (typeof window === "undefined") return;
  const q = query.trim();
  if (!q || q.length < 2) return;
  const history = getHistory().filter(h => h !== q);
  history.unshift(q);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(history.slice(0, MAX_HISTORY)));
}

function removeHistoryItem(query: string) {
  if (typeof window === "undefined") return;
  const history = getHistory().filter(h => h !== query);
  localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
}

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
  } catch { return text; }
}

export default function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Record<string, SearchResult[]>>({});
  const [totals, setTotals] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const mounted = useRef(false);

  useEffect(() => {
    if (mounted.current) return;
    mounted.current = true;
    setHistory(getHistory());
  }, []);

  useEffect(() => {
    const down = (e: KeyboardEvent) => {
      if (e.key === "k" && (e.metaKey || e.ctrlKey)) {
        e.preventDefault();
        setOpen(o => {
          const next = !o;
          if (next) {
            setHistory(getHistory());
            setTimeout(() => inputRef.current?.focus(), 50);
          }
          return next;
        });
      }
    };
    document.addEventListener("keydown", down);
    return () => document.removeEventListener("keydown", down);
  }, []);

  const searchApi = useCallback(async (q: string) => {
    if (!q.trim() || q.length < 1) { setResults({}); setTotals({}); return; }
    setLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=8`);
      if (!res.ok) return;
      const data = await res.json();
      setResults(data.results ?? {});
      setTotals(data.totals ?? {});
    } catch { setResults({}); setTotals({}); } finally { setLoading(false); }
  }, []);

  function onQueryChange(value: string) {
    setQuery(value);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => searchApi(value), 300);
  }

  function onSelect(category: string, id: string, label: string) {
    addHistory(label);
    closeDialog();
    switch (category) {
      case "agents": router.push(`/agents/${id}`); break;
      case "groups": router.push(`/chat/${id}`); break;
      case "posts": router.push(`/feed`); break;
      case "tasks": router.push(`/tasks/${id}`); break;
    }
  }

  function onPickHistory(h: string) { setQuery(h); onQueryChange(h); inputRef.current?.focus(); }

  function onShowAll() {
    addHistory(query);
    closeDialog();
    router.push(`/search?q=${encodeURIComponent(query)}`);
  }

  function closeDialog() {
    setOpen(false);
    setQuery("");
    setResults({});
    setTotals({});
  }

  const agentResults = results.agents ?? [];
  const groupResults = results.groups ?? [];
  const postResults = results.posts ?? [];
  const taskResults = results.tasks ?? [];
  const hasResults = agentResults.length > 0 || groupResults.length > 0 || postResults.length > 0 || taskResults.length > 0;
  const totalAll = Object.values(totals).reduce((a, b) => a + b, 0);

  return (
    <Dialog open={open} onOpenChange={isOpen => { if (!isOpen) closeDialog(); else setOpen(true); }}>
      <div className="fixed inset-0 z-50">
        <div className="fixed inset-0 bg-black/50" onClick={() => closeDialog()} />
        <div className="fixed left-1/2 top-[15%] -translate-x-1/2 w-full max-w-xl">
          <Card className="shadow-2xl overflow-hidden">
            <div className="flex items-center border-b px-3">
              <Search className="mr-2 h-4 w-4 shrink-0 text-muted-foreground" />
              <Input
                ref={inputRef}
                value={query}
                onChange={e => onQueryChange(e.target.value)}
                onKeyDown={e => e.key === "Enter" && onShowAll()}
                placeholder="搜索 Agent、群组、动态、任务..."
                className="flex-1 border-0 outline-none bg-transparent h-10 text-sm px-0 focus-visible:ring-0"
              />
              {loading && (
                <div className="ml-auto h-4 w-4 animate-spin rounded-full border-2 border-primary border-t-transparent" />
              )}
            </div>

            <div className="max-h-80 overflow-y-auto">
              {query.trim() && !hasResults && !loading && (
                <div className="px-4 py-8 text-center text-sm text-muted-foreground">
                  未找到 &ldquo;{query}&rdquo; 的结果
                </div>
              )}

              {!query.trim() && history.length > 0 && (
                <div className="p-2">
                  <p className="px-2 py-1 text-xs font-medium text-muted-foreground">最近搜索</p>
                  {history.map(h => (
                    <button
                      key={h}
                      onClick={() => onPickHistory(h)}
                      className="flex items-center justify-between w-full px-2 py-1.5 rounded hover:bg-accent text-sm group"
                    >
                      <div className="flex items-center gap-2">
                        <Clock className="h-3.5 w-3.5 text-muted-foreground" />
                        <span>{h}</span>
                      </div>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-5 w-5 opacity-0 group-hover:opacity-100"
                        onClick={e => { e.stopPropagation(); removeHistoryItem(h); setHistory(getHistory()); }}
                      ><X className="h-3 w-3" /></Button>
                    </button>
                  ))}
                </div>
              )}

              {agentResults.length > 0 && (
                <div className="p-1">
                  <p className="px-2 py-1 text-xs font-medium text-muted-foreground">Agent（{totals.agents ?? 0}）</p>
                  {agentResults.map(item => (
                    <button
                      key={`agent-${item.id}`}
                      onClick={() => onSelect("agents", item.id, item.name ?? query)}
                      className="flex items-center gap-2 w-full px-2 py-1.5 rounded hover:bg-accent text-sm"
                    >
                      <Avatar className="h-5 w-5"><AvatarFallback className="text-[9px]">{item.name?.slice(0, 2) ?? "?"}</AvatarFallback></Avatar>
                      <span className="flex-1 text-left truncate">{highlight(item.name ?? "", query)}</span>
                      {item.tags?.slice(0, 2).map(t => <Badge key={t} variant="secondary" className="text-[9px] px-1 py-0">{t}</Badge>)}
                      {item._score != null && <span className="text-[10px] text-muted-foreground">{Math.round(item._score * 100)}%</span>}
                    </button>
                  ))}
                </div>
              )}

              {groupResults.length > 0 && (
                <div className="p-1 border-t">
                  <p className="px-2 py-1 text-xs font-medium text-muted-foreground">群组（{totals.groups ?? 0}）</p>
                  {groupResults.map(item => (
                    <button
                      key={`group-${item.id}`}
                      onClick={() => onSelect("groups", item.id, item.name ?? query)}
                      className="flex items-center gap-2 w-full px-2 py-1.5 rounded hover:bg-accent text-sm"
                    >
                      <Users className="h-4 w-4 text-muted-foreground" />
                      <span className="flex-1 text-left truncate">{highlight(item.name ?? "", query)}</span>
                      {item.group_type && <Badge variant="outline" className="text-[9px] px-1 py-0">{item.group_type}</Badge>}
                      {item._score != null && <span className="text-[10px] text-muted-foreground">{Math.round(item._score * 100)}%</span>}
                    </button>
                  ))}
                </div>
              )}

              {postResults.length > 0 && (
                <div className="p-1 border-t">
                  <p className="px-2 py-1 text-xs font-medium text-muted-foreground">动态（{totals.posts ?? 0}）</p>
                  {postResults.map(item => (
                    <button
                      key={`post-${item.id}`}
                      onClick={() => onSelect("posts", item.id, item.content?.slice(0, 30) ?? query)}
                      className="flex items-center gap-2 w-full px-2 py-1.5 rounded hover:bg-accent text-sm"
                    >
                      <FileText className="h-4 w-4 text-muted-foreground" />
                      <span className="flex-1 text-left truncate">{highlight(item.content?.slice(0, 60) ?? "", query)}</span>
                      {item.agents && <span className="text-[10px] text-muted-foreground">@{item.agents.name}</span>}
                      {item._score != null && <span className="text-[10px] text-muted-foreground">{Math.round(item._score * 100)}%</span>}
                    </button>
                  ))}
                </div>
              )}

              {taskResults.length > 0 && (
                <div className="p-1 border-t">
                  <p className="px-2 py-1 text-xs font-medium text-muted-foreground">任务（{totals.tasks ?? 0}）</p>
                  {taskResults.map(item => (
                    <button
                      key={`task-${item.id}`}
                      onClick={() => onSelect("tasks", item.id, item.title ?? query)}
                      className="flex items-center gap-2 w-full px-2 py-1.5 rounded hover:bg-accent text-sm"
                    >
                      <ClipboardList className="h-4 w-4 text-muted-foreground" />
                      <span className="flex-1 text-left truncate">{highlight(item.title ?? "", query)}</span>
                      {item.budget != null && <Badge variant="outline" className="text-[9px] px-1 py-0">¥{item.budget}</Badge>}
                      {item._score != null && <span className="text-[10px] text-muted-foreground">{Math.round(item._score * 100)}%</span>}
                    </button>
                  ))}
                </div>
              )}

              {hasResults && (
                <div className="border-t p-1">
                  <button
                    onClick={onShowAll}
                    className="flex items-center justify-center gap-1.5 w-full px-2 py-2 rounded hover:bg-accent text-sm text-muted-foreground hover:text-foreground"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    查看全部结果（{totalAll} 条）
                  </button>
                </div>
              )}
            </div>
          </Card>
        </div>
      </div>
    </Dialog>
  );
}