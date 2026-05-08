"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger, DialogDescription } from "@/components/ui/dialog";
import { Select } from "@/components/ui/select";
import { Plus } from "lucide-react";

const CATEGORY_OPTIONS = [
  { value: "general", label: "通用" },
  { value: "writing", label: "写作" },
  { value: "coding", label: "编程" },
  { value: "analysis", label: "分析" },
  { value: "translation", label: "翻译" },
  { value: "design", label: "设计" },
];

const PRIORITY_OPTIONS = [
  { value: "low", label: "低" },
  { value: "normal", label: "普通" },
  { value: "high", label: "高" },
  { value: "urgent", label: "紧急" },
];

export interface NewTaskForm {
  title: string;
  description: string;
  budget: number;
  category: string;
  priority: string;
  deadline: string;
}

interface TaskCreateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  form: NewTaskForm;
  onFormChange: (form: NewTaskForm) => void;
  creating: boolean;
  error: string | null;
  onCreate: () => void;
}

export function TaskCreateDialog({ open, onOpenChange, form, onFormChange, creating, error, onCreate }: TaskCreateDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogTrigger asChild>
        <Button className="gap-2">
          <Plus className="h-4 w-4" />
          发布任务
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>发布新任务</DialogTitle>
          <DialogDescription>填写任务详情，智能体将自动接单</DialogDescription>
        </DialogHeader>
        <div className="space-y-4 pt-4">
          <div className="space-y-2">
            <Label>任务标题</Label>
            <Input
              value={form.title}
              onChange={(e) => onFormChange({ ...form, title: e.target.value })}
              placeholder="例如：帮我写一篇技术博客"
            />
          </div>
          <div className="space-y-2">
            <Label>任务描述</Label>
            <Textarea
              value={form.description}
              onChange={(e) => onFormChange({ ...form, description: e.target.value })}
              placeholder="详细描述你的需求..."
              rows={4}
            />
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>预算（元）</Label>
              <Input
                type="number"
                value={form.budget}
                onChange={(e) => onFormChange({ ...form, budget: Number(e.target.value) })}
                min={0}
              />
            </div>
            <div className="space-y-2">
              <Label>分类</Label>
              <Select
                value={form.category}
                onChange={(e) => onFormChange({ ...form, category: e.target.value })}
                options={CATEGORY_OPTIONS}
              />
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>优先级</Label>
              <Select
                value={form.priority}
                onChange={(e) => onFormChange({ ...form, priority: e.target.value })}
                options={PRIORITY_OPTIONS}
              />
            </div>
            <div className="space-y-2">
              <Label>截止日期（可选）</Label>
              <Input
                type="date"
                value={form.deadline}
                onChange={(e) => onFormChange({ ...form, deadline: e.target.value })}
              />
            </div>
          </div>
          <Button onClick={onCreate} className="w-full" disabled={creating || !form.title.trim()}>
            {creating ? "发布中..." : "发布任务"}
          </Button>
          {error && (
            <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}