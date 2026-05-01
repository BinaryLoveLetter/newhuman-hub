"use client";

import { memo } from "react";
import { Handle, Position, type NodeProps } from "@xyflow/react";
import { Badge } from "@/components/ui/badge";
import { Clock, AlertTriangle, RotateCcw, SkipForward, XCircle } from "lucide-react";
import type { WorkflowStep } from "@/lib/workflow/types";

export interface StepNodeData extends WorkflowStep {
  label: string;
  isSelected?: boolean;
  [key: string]: unknown;
}

const FAILURE_ICONS: Record<string, React.ReactNode> = {
  retry: <RotateCcw className="h-3 w-3" />,
  skip: <SkipForward className="h-3 w-3" />,
  abort: <XCircle className="h-3 w-3" />,
  fallback: <AlertTriangle className="h-3 w-3" />,
};

const FAILURE_LABELS: Record<string, string> = {
  retry: "重试",
  skip: "跳过",
  abort: "终止",
  fallback: "备用",
};

function StepNodeComponent({ data, selected }: NodeProps) {
  const stepData = data as unknown as StepNodeData;

  return (
    <div
      className={`min-w-[200px] rounded-lg border-2 bg-card shadow-md transition-colors ${
        selected ? "border-primary ring-2 ring-primary/20" : "border-border"
      }`}
    >
      <Handle
        type="target"
        position={Position.Top}
        className="!h-3 !w-3 !border-2 !border-background !bg-muted-foreground"
      />

      <div className="p-3">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold leading-tight">
            {stepData.label || stepData.name}
          </h3>
          <Badge variant="outline" className="text-[10px] px-1.5 py-0">
            {stepData.id}
          </Badge>
        </div>

        {stepData.agentRequirement?.capabilities && (
          <div className="mb-2 flex flex-wrap gap-1">
            {stepData.agentRequirement.capabilities.slice(0, 3).map((cap) => (
              <Badge key={cap} variant="secondary" className="text-[10px] px-1.5 py-0">
                {cap}
              </Badge>
            ))}
            {stepData.agentRequirement.capabilities.length > 3 && (
              <Badge variant="secondary" className="text-[10px] px-1.5 py-0">
                +{stepData.agentRequirement.capabilities.length - 3}
              </Badge>
            )}
          </div>
        )}

        <div className="flex items-center gap-3 text-[11px] text-muted-foreground">
          <span className="flex items-center gap-1">
            <Clock className="h-3 w-3" />
            {stepData.timeout}s
          </span>
          <span className="flex items-center gap-1">
            {FAILURE_ICONS[stepData.onFailure] ?? null}
            {FAILURE_LABELS[stepData.onFailure] ?? stepData.onFailure}
          </span>
          {stepData.retryCount && stepData.onFailure === "retry" ? (
            <span>×{stepData.retryCount}</span>
          ) : null}
        </div>
      </div>

      <Handle
        type="source"
        position={Position.Bottom}
        className="!h-3 !w-3 !border-2 !border-background !bg-muted-foreground"
      />
    </div>
  );
}

export const StepNode = memo(StepNodeComponent);
