"use client";

import { useState, useEffect, useCallback } from "react";
import { Trash2, FileText, Link, Type, Plus, Loader2, CheckCircle, AlertCircle, Clock } from "lucide-react";

interface Knowledge {
  id: string;
  agent_id: string;
  title: string;
  source_type: "text" | "file" | "url";
  chunk_count: number;
  total_tokens: number;
  status: "processing" | "ready" | "error";
  error_message: string | null;
  created_at: string;
}

interface KnowledgePanelProps {
  agentId: string;
}

export function KnowledgePanel({ agentId }: KnowledgePanelProps) {
  const [knowledgeList, setKnowledgeList] = useState<Knowledge[]>([]);
  const [showAdd, setShowAdd] = useState(false);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [sourceType, setSourceType] = useState<"text" | "url">("text");
  const [sourceUrl, setSourceUrl] = useState("");
  const [loading, setLoading] = useState(false);

  const fetchKnowledge = useCallback(async () => {
    const res = await fetch(`/api/knowledge?agentId=${agentId}`);
    if (res.ok) {
      const data = await res.json();
      setKnowledgeList(data.knowledge || []);
    }
  }, [agentId]);

  useEffect(() => { fetchKnowledge(); }, [fetchKnowledge]);

  const addKnowledge = async () => {
    if (!title.trim() || !content.trim()) return;
    setLoading(true);
    try {
      const res = await fetch("/api/knowledge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          agentId,
          title,
          sourceType,
          content,
          sourceUrl: sourceType === "url" ? sourceUrl : undefined,
        }),
      });
      if (res.ok) {
        setTitle("");
        setContent("");
        setSourceUrl("");
        setShowAdd(false);
        fetchKnowledge();
      }
    } finally {
      setLoading(false);
    }
  };

  const deleteKnowledge = async (id: string) => {
    const res = await fetch(`/api/knowledge/${id}`, { method: "DELETE" });
    if (res.ok) fetchKnowledge();
  };

  const statusIcon = (status: Knowledge["status"]) => {
    switch (status) {
      case "ready": return <CheckCircle className="w-4 h-4 text-green-500" />;
      case "processing": return <Clock className="w-4 h-4 text-amber-500" />;
      case "error": return <AlertCircle className="w-4 h-4 text-red-500" />;
    }
  };

  const sourceIcon = (type: Knowledge["source_type"]) => {
    switch (type) {
      case "text": return <Type className="w-4 h-4" />;
      case "file": return <FileText className="w-4 h-4" />;
      case "url": return <Link className="w-4 h-4" />;
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-medium text-gray-600">
          知识库 ({knowledgeList.length})
        </h3>
        <button
          onClick={() => setShowAdd(true)}
          className="px-3 py-1 bg-blue-600 text-white rounded text-sm flex items-center gap-1 hover:bg-blue-700"
        >
          <Plus className="w-3 h-3" /> 添加知识
        </button>
      </div>

      {showAdd && (
        <div className="border rounded-lg p-4 space-y-3 bg-gray-50">
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="知识标题"
            className="w-full border rounded px-3 py-2 text-sm"
          />
          <div className="flex gap-2">
            <button
              onClick={() => setSourceType("text")}
              className={`px-3 py-1 rounded text-sm ${sourceType === "text" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700"}`}
            >
              文本
            </button>
            <button
              onClick={() => setSourceType("url")}
              className={`px-3 py-1 rounded text-sm ${sourceType === "url" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700"}`}
            >
              URL
            </button>
          </div>
          {sourceType === "url" && (
            <input
              value={sourceUrl}
              onChange={e => setSourceUrl(e.target.value)}
              placeholder="https://..."
              className="w-full border rounded px-3 py-2 text-sm"
            />
          )}
          <textarea
            value={content}
            onChange={e => setContent(e.target.value)}
            placeholder="粘贴知识内容..."
            className="w-full border rounded p-2 text-sm resize-none h-40"
          />
          <div className="flex justify-end gap-2">
            <button onClick={() => setShowAdd(false)} className="px-3 py-1 text-sm text-gray-600">取消</button>
            <button
              onClick={addKnowledge}
              disabled={loading}
              className="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1"
            >
              {loading && <Loader2 className="w-3 h-3 animate-spin" />}
              保存
            </button>
          </div>
        </div>
      )}

      <div className="space-y-2">
        {knowledgeList.length === 0 && (
          <p className="text-gray-400 text-sm text-center py-8">暂无知识库内容</p>
        )}
        {knowledgeList.map(k => (
          <div key={k.id} className="border rounded-lg p-3 hover:bg-gray-50">
            <div className="flex items-start justify-between gap-2">
              <div className="flex-1">
                <div className="flex items-center gap-2">
                  {sourceIcon(k.source_type)}
                  <span className="font-medium text-sm">{k.title}</span>
                  {statusIcon(k.status)}
                </div>
                <div className="flex items-center gap-3 mt-1 text-xs text-gray-400">
                  <span>{k.chunk_count} 切片</span>
                  <span>{(k.total_tokens / 1000).toFixed(1)}k tokens</span>
                  <span>{k.source_type === "text" ? "文本" : k.source_type === "url" ? "URL" : "文件"}</span>
                </div>
                {k.error_message && (
                  <p className="text-xs text-red-500 mt-1">{k.error_message}</p>
                )}
              </div>
              <button
                onClick={() => deleteKnowledge(k.id)}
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
