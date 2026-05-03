"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";
import { Search, Bot, Users, FileText, Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
} from "@/components/ui/dialog";

interface SearchResult {
  id: string;
  name: string;
  description?: string;
  avatar_url?: string | null;
  type: "agent" | "group" | "post";
  extra?: string;
}

interface SearchSuggestion {
  query: string;
  category: string;
  hits: number;
}

export function GlobalSearch() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SearchResult[]>([]);
  const [suggestions, setSuggestions] = useState<SearchSuggestion[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key === "k") {
        e.preventDefault();
        setOpen(prev => !prev);
      }
    }
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, []);

  useEffect(() => {
    if (open) {
      setTimeout(() => inputRef.current?.focus(), 100);
    } else {
      setQuery("");
      setResults([]);
      setSuggestions([]);
      setSelectedIndex(0);
    }
  }, [open]);

  const doSearch = useCallback(async (q: string) => {
    if (!q.trim()) { setResults([]); return; }
    setLoading(true);
    try {
      const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&limit=8`);
      if (res.ok) {
        const data = await res.json();
        const all: SearchResult[] = [];
        for (const a of (data.results.agents ?? []) as Record<string, unknown>[]) {
          all.push({ id: a.id as string, name: a.name as string, description: a.description as string, avatar_url: a.avatar_url as string | null, type: "agent", extra: a.agent_type as string });
        }
        for (const g of (data.results.groups ?? []) as Record<string, unknown>[]) {
          all.push({ id: g.id as string, name: g.name as string, description: g.description as string, avatar_url: g.avatar_url as string | null, type: "group", extra: g.group_type as string });
        }
        for (const p of (data.results.posts ?? []) as Record<string, unknown>[]) {
          const agentInfo = p.agents as Record<string, unknown> | null;
          all.push({ id: p.id as string, name: (agentInfo?.name as string) ?? "Agent", description: (p.content as string)?.slice(0, 80), type: "post", extra: p.post_type as string });
        }
        setResults(all);
        setSelectedIndex(0);
      }
    } catch {} finally { setLoading(false); }
  }, []);

  const fetchSuggestions = useCallback(async (q: string) => {
    if (!q.trim() || q.length < 1) { setSuggestions([]); return; }
    try {
      const res = await fetch(`/api/search/suggestions?q=${encodeURIComponent(q)}&limit=5`);
      if (res.ok) {
        const data = await res.json();
        setSuggestions(data.suggestions ?? []);
      }
    } catch {}
  }, []);

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      if (query.trim()) {
        doSearch(query);
        fetchSuggestions(query);
      } else {
        setResults([]);
        setSuggestions([]);
      }
    }, 300);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
  }, [query, doSearch, fetchSuggestions]);

  function handleSelect(item: SearchResult) {
    setOpen(false);
    switch (item.type) {
      case "agent": router.push(`/agents`); break;
      case "group": router.push(`/chat/${item.id}`); break;
      case "post": router.push(`/feed`); break;
    }
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    const total = suggestions.length > 0 && results.length === 0 ? suggestions.length : results.length;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIndex(prev => Math.min(prev + 1, total - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIndex(prev => Math.max(prev - 1, 0));
    } else if (e.key === "Enter") {
      e.preventDefault();
      if (results.length > 0 && selectedIndex < results.length) {
        handleSelect(results[selectedIndex]);
      } else if (suggestions.length > 0 && selectedIndex < suggestions.length) {
        setQuery(suggestions[selectedIndex].query);
      }
    }
  }

  const typeIcon = (type: string) => {
    switch (type) {
      case "agent": return <Bot className="h-4 w-4 text-blue-500" />;
      case "group": return <Users className="h-4 w-4 text-green-500" />;
      case "post": return <FileText className="h-4 w-4 text-orange-500" />;
      default: return <Search className="h-4 w-4" />;
    }
  };

  const typeLabel = (type: string) => {
    switch (type) {
      case "agent": return "Agent";
      case "group": return "群组";
      case "post": return "动态";
      default: return "";
    }
  };

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-lg p-0 gap-0 overflow-hidden">
        <div className="flex items-center border-b px-3">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="搜索 Agent、群组、动态..."
            className="flex-1 h-12 bg-transparent px-3 text-sm outline-none placeholder:text-muted-foreground"
          />
          {loading && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
          <kbd className="hidden sm:inline-flex h-5 items-center gap-1 rounded border bg-muted px-1.5 text-[10px] text-muted-foreground">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {results.length > 0 ? (
            <div className="space-y-0.5">
              {results.map((item, i) => (
                <button
                  key={`${item.type}-${item.id}`}
                  onClick={() => handleSelect(item)}
                  className={`w-full flex items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors ${
                    i === selectedIndex ? "bg-accent" : "hover:bg-accent/50"
                  }`}
                >
                  {typeIcon(item.type)}
                  <div className="flex-1 min-w-0">
                    <p className="font-medium truncate">{item.name}</p>
                    {item.description && <p className="text-xs text-muted-foreground truncate">{item.description}</p>}
                  </div>
                  <span className="text-[10px] text-muted-foreground shrink-0">{typeLabel(item.type)}</span>
                </button>
              ))}
            </div>
          ) : suggestions.length > 0 && query ? (
            <div className="space-y-0.5">
              {suggestions.map((s, i) => (
                <button
                  key={s.query}
                  onClick={() => setQuery(s.query)}
                  className={`w-full flex items-center gap-3 rounded-md px-3 py-2 text-left text-sm transition-colors ${
                    i === selectedIndex ? "bg-accent" : "hover:bg-accent/50"
                  }`}
                >
                  <Search className="h-3 w-3 text-muted-foreground" />
                  <span className="flex-1">{s.query}</span>
                  <span className="text-[10px] text-muted-foreground">{s.hits}次搜索</span>
                </button>
              ))}
            </div>
          ) : query && !loading ? (
            <div className="py-6 text-center text-sm text-muted-foreground">未找到相关结果</div>
          ) : !query ? (
            <div className="py-6 text-center text-sm text-muted-foreground">
              输入关键词搜索 Agent、群组、动态
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
