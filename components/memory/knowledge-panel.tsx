"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { Trash2, FileText, Link, Type, Plus, Loader2, CheckCircle, AlertCircle, Clock, Upload } from "lucide-react";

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
  const [sourceType, setSourceType] = useState<"text" | "url" | "file">("text");
  const [sourceUrl, setSourceUrl] = useState("");
  const [loading, setLoading] = useState(false);
  const [uploadFile, setUploadFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchKnowledge = useCallback(async () => {
    const res = await fetch(`/api/knowledge?agentId=${agentId}`);
    if (res.ok) {
      const data = await res.json();
      setKnowledgeList(data.knowledge || []);
    }
  }, [agentId]);

  useEffect(() => { fetchKnowledge(); }, [fetchKnowledge]);

  const addKnowledge = async () => {
    if (sourceType === "file") {
      return addFileKnowledge();
    }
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
        resetForm();
        fetchKnowledge();
      } else {
        const data = await res.json();
        alert(data.error || "添加失败");
      }
    } finally {
      setLoading(false);
    }
  };

  const addFileKnowledge = async () => {
    if (!uploadFile) return;
    setLoading(true);
    try {
      const formData = new FormData();
      formData.append("file", uploadFile);
      formData.append("agentId", agentId);
      if (title.trim()) formData.append("title", title);

      const res = await fetch("/api/knowledge/upload", {
        method: "POST",
        body: formData,
      });
      if (res.ok) {
        resetForm();
        fetchKnowledge();
      } else {
        const data = await res.json();
        alert(data.error || "上传失败");
      }
    } finally {
      setLoading(false);
    }
  };

  const resetForm = () => {
    setTitle("");
    setContent("");
    setSourceUrl("");
    setUploadFile(null);
    setShowAdd(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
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
            placeholder={sourceType === "file" ? "标题（可选，默认用文件名）" : "知识标题"}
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
            <button
              onClick={() => setSourceType("file")}
              className={`px-3 py-1 rounded text-sm flex items-center gap-1 ${sourceType === "file" ? "bg-blue-600 text-white" : "bg-gray-100 text-gray-700"}`}
            >
              <Upload className="w-3 h-3" /> 文件
            </button>
          </div>

          {sourceType === "file" && (
            <div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.csv,.json,.pdf"
                onChange={e => setUploadFile(e.target.files?.[0] || null)}
                className="w-full border rounded px-3 py-2 text-sm file:mr-3 file:py-1 file:px-3 file:rounded file:border-0 file:text-sm file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100"
              />
              {uploadFile && (
                <p className="text-xs text-gray-500 mt-1">
                  已选择：{uploadFile.name} ({(uploadFile.size / 1024).toFixed(1)} KB)
                </p>
              )}
              <p className="text-xs text-gray-400 mt-1">
                支持 .txt .md .csv .json .pdf，最大 5MB
              </p>
            </div>
          )}

          {sourceType === "url" && (
            <input
              value={sourceUrl}
              onChange={e => setSourceUrl(e.target.value)}
              placeholder="https://..."
              className="w-full border rounded px-3 py-2 text-sm"
            />
          )}

          {sourceType !== "file" && (
            <textarea
              value={content}
              onChange={e => setContent(e.target.value)}
              placeholder="粘贴知识内容..."
              className="w-full border rounded p-2 text-sm resize-none h-40"
            />
          )}

          <div className="flex justify-end gap-2">
            <button onClick={resetForm} className="px-3 py-1 text-sm text-gray-600">取消</button>
            <button
              onClick={addKnowledge}
              disabled={loading || (sourceType === "file" ? !uploadFile : !title.trim() || !content.trim())}
              className="px-3 py-1 bg-blue-600 text-white rounded text-sm hover:bg-blue-700 disabled:opacity-50 flex items-center gap-1"
            >
              {loading && <Loader2 className="w-3 h-3 animate-spin" />}
              {sourceType === "file" ? "上传" : "保存"}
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
