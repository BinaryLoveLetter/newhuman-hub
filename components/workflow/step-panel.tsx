"use client";

import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Separator } from "@/components/ui/separator";
import { X, Plus, Trash2 } from "lucide-react";
import type { WorkflowStep, OnFailureStrategy } from "@/lib/workflow/types";

const FAILURE_OPTIONS: { value: OnFailureStrategy; label: string }[] = [
  { value: "retry", label: "重试" },
  { value: "skip", label: "跳过" },
  { value: "abort", label: "终止" },
  { value: "fallback", label: "备用" },
];

interface StepPanelProps {
  step: WorkflowStep;
  onChange: (updated: WorkflowStep) => void;
  onClose: () => void;
  onDelete: () => void;
}

export function StepPanel({ step, onChange, onClose, onDelete }: StepPanelProps) {
  function updateField<K extends keyof WorkflowStep>(key: K, value: WorkflowStep[K]) {
    onChange({ ...step, [key]: value });
  }

  function updateCapability(index: number, value: string) {
    const caps = [...(step.agentRequirement.capabilities ?? [])];
    caps[index] = value;
    onChange({
      ...step,
      agentRequirement: { ...step.agentRequirement, capabilities: caps },
    });
  }

  function addCapability() {
    onChange({
      ...step,
      agentRequirement: {
        ...step.agentRequirement,
        capabilities: [...(step.agentRequirement.capabilities ?? []), ""],
      },
    });
  }

  function removeCapability(index: number) {
    const caps = step.agentRequirement.capabilities.filter((_, i) => i !== index);
    onChange({
      ...step,
      agentRequirement: { ...step.agentRequirement, capabilities: caps },
    });
  }

  return (
    <div className="flex h-full w-80 flex-col border-l bg-background">
      <div className="flex items-center justify-between border-b px-4 py-3">
        <h3 className="text-sm font-semibold">步骤属性</h3>
        <Button variant="ghost" size="icon" className="h-7 w-7" onClick={onClose}>
          <X className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex-1 overflow-y-auto p-4 space-y-4">
        <div className="space-y-2">
          <Label className="text-xs">步骤 ID</Label>
          <Input
            value={step.id}
            onChange={(e) => updateField("id", e.target.value)}
            className="h-8 text-sm"
            placeholder="step_1"
          />
        </div>

        <div className="space-y-2">
          <Label className="text-xs">步骤名称</Label>
          <Input
            value={step.name}
            onChange={(e) => updateField("name", e.target.value)}
            className="h-8 text-sm"
            placeholder="资料调研"
          />
        </div>

        <Separator />

        <div className="space-y-2">
          <Label className="text-xs">Agent 能力要求</Label>
          <div className="space-y-1.5">
            {step.agentRequirement.capabilities.map((cap, i) => (
              <div key={i} className="flex items-center gap-1.5">
                <Input
                  value={cap}
                  onChange={(e) => updateCapability(i, e.target.value)}
                  className="h-7 text-sm"
                  placeholder="如 writing"
                />
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0"
                  onClick={() => removeCapability(i)}
                >
                  <Trash2 className="h-3 w-3 text-destructive" />
                </Button>
              </div>
            ))}
          </div>
          <Button variant="outline" size="sm" className="h-7 gap-1 text-xs" onClick={addCapability}>
            <Plus className="h-3 w-3" />
            添加能力
          </Button>
        </div>

        <div className="space-y-2">
          <Label className="text-xs">输入模板</Label>
          <Textarea
            value={step.inputTemplate}
            onChange={(e) => updateField("inputTemplate", e.target.value)}
            className="min-h-[80px] text-sm"
            placeholder="使用 {{step_1.output}} 引用上游输出"
          />
        </div>

        <Separator />

        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-2">
            <Label className="text-xs">超时（秒）</Label>
            <Input
              type="number"
              value={step.timeout}
              onChange={(e) => updateField("timeout", parseInt(e.target.value, 10) || 60)}
              className="h-8 text-sm"
              min={1}
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs">失败策略</Label>
            <select
              value={step.onFailure}
              onChange={(e) => updateField("onFailure", e.target.value as OnFailureStrategy)}
              className="flex h-8 w-full rounded-md border border-input bg-background px-2 text-sm"
            >
              {FAILURE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        {step.onFailure === "retry" && (
          <div className="space-y-2">
            <Label className="text-xs">最大重试次数</Label>
            <Input
              type="number"
              value={step.retryCount ?? 1}
              onChange={(e) => updateField("retryCount", parseInt(e.target.value, 10) || 1)}
              className="h-8 text-sm"
              min={0}
              max={10}
            />
          </div>
        )}
      </div>

      <div className="border-t p-3">
        <Button
          variant="destructive"
          size="sm"
          className="w-full gap-1"
          onClick={onDelete}
        >
          <Trash2 className="h-3.5 w-3.5" />
          删除步骤
        </Button>
      </div>
    </div>
  );
}
