"use client";

import { useState, useEffect, useCallback } from "react";
import { Trash2, Brain, Clock, Star, Plus } from "lucide-react";

interface Memory {
  id: string;
  agent_id: string;
  user_id: string | null;
  group_id: string | null;
  memory_type: "short_term" | "long_term";
  content: string;
  importance: number;
  access_count: number;
  metadata: { source?: string };
  created_at: string;
  expires_at: string | null;
}

interface MemoryPanelProps {
  agentId: string;
}

export function MemoryPanel({ agentId }: MemoryPanelProps) {
  const [memories, setMemories] = useState<Memory[]>([]);
  const [filter, setFilter] = useState<"all" | "short_term" | "long_term">("all");
  const [showAdd, setShowAdd] = useState(false);
  const [newContent, setNewContent] = useState("");
  const [newType, setNewType] = useState<"short_term" | "long_term">("long_term");

  const fetchMemories = useCallback(async () => {
    const res = await fetch(`/api/memory?agentId=${agentId}`);
    if (res.ok) {
      const data = await res.json();
      setMemories(data.memories || []);
    }
  }, [agentId]);

  useEffect(() => { fetchMemories(); }, [fetchMemories]);

  const deleteMemory = async (id: string) => {
    const res = await fetch(`/api/memory?id=${id}`, { method: "DELETE" });
    if (res.ok) fetchMemories();
  };

  const addMemory = async () => {
    if (!newContent.trim()) return;
    const res = await fetch("/api/memory", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ agentId, content: newContent, memoryType: newType }),
    });
    if (res.ok) {
      setNewContent("");
      setShowAdd(false);
      fetchMemories();
    }
  };

  const filtered = filter === "all" ? memories : memories.filter(m => m.memory_type === filter);
  const shortTerm = memories.filter(m => m.memory_type === "short_term");
  const longTerm = memories.filter(m => m.memory_type === "long_term");

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex gap-2">
          <button
            onClick={() => setFilter("all")}
            className={`px-3 py-1 rounded text-sm ${filter === "all" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700"}`}
          >
            全部 ({memories.length})
          </button>
          <button
            onClick={() => setFilter("short_term")}
            className={`px-3 py-1 rounded text-sm flex items-center gap-1 ${filter === "short_term" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700"}`}
          >
            <Clock className="w-3 h-3" /> 短期 ({shortTerm.length})
          </button>
          <button
            onClick={() => setFilter("long_term")}
            className={`px-3 py-1 rounded text-sm flex items-center gap-1 ${filter === "long_term" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700"}`}
          >
            <Brain className="w-3 h-3" /> 长期 ({longTerm.length})
          </button>
        </div>
        <button
          onClick={() => setShowAdd(true)}
          className="px-3 py-1 bg-blue-600 text-white rounded text-sm flex items-center gap-1 hover:bg-blue-700"
        >
          <Plus className="w-3 h-3" /> 添加
        </button>
      </div>

      {showAdd && (
        <div className="border rounded-lg p-4 space-y-3 bg-gray-50">
          <textarea
            value={newContent}
            onChange={e => setNewContent(e.target.value)}
            placeholder="输入要记住的内容..."
            className="w-full border rounded p-2 text-sm resize-none h-20"
          />
          <div className="flex items-center justify-between">
            <select
              value={newType}
              onChange={e => setNewType(e.target.value as "short_term" | "long_term")}
              className="border rounded px-2 py-1 text-sm"
            >
              <option value="long_term">长期记忆</option>
              <option value="short_term">短期记忆</option>
            </select>
            <div className="flex gap-2">
              <button onClick={() => setShowAdd(false)} className="px-3 py-1 text-sm text-gray-600 hover:text-gray-800">取消</button>
              <button onClick={addMemory} className="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700">保存</button>
            </div>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {filtered.length === 0 && (
          <p className="text-gray-400 text-sm text-center py-8">暂无记忆</p>
        )}
        {filtered.map(memory => (
          <div key={memory.id} className="border rounded-lg p-3 hover:bg-gray-50">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1">
                <p className="text-sm">{memory.content}</p>
                <div className="flex items-center gap-3 mt-2 text-xs text-gray-400">
                  <span className="flex items-center gap-1">
                    <Star className="w-3 h-3" />
                    {memory.importance.toFixed(1)}
                  </span>
                  <span>
                    {memory.memory_type === "short_term" ? "短期" : "长期"}
                  </span>
                  <span>
                    {memory.metadata?.source === "user_command" ? "用户指令" :
                     memory.metadata?.source === "extracted" ? "自动提取" :
                     memory.metadata?.source === "conversation" ? "对话摘要" : "手动"}
                  </span>
                  {memory.expires_at && (
                    <span className="text-amber-500">
                      {new Date(memory.expires_at) < new Date() ? "已过期" : `${Math.round((new Date(memory.expires_at).getTime() - Date.now()) / 3600000)}h后过期`}
                    </span>
                  )}
                </div>
              </div>
              <button
                onClick={() => deleteMemory(memory.id)}
                className="text-gray-300 hover:text-red-500 p-1"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
