"use client";

import {
  BaseEdge,
  EdgeLabelRenderer,
  getBezierPath,
  type EdgeProps,
} from "@xyflow/react";

export interface DataMappingEdgeData {
  mappings?: Record<string, string>;
  label?: string;
  [key: string]: unknown;
}

function DataMappingEdgeComponent({
  id,
  sourceX,
  sourceY,
  targetX,
  targetY,
  sourcePosition,
  targetPosition,
  data,
  selected,
}: EdgeProps) {
  const edgeData = data as DataMappingEdgeData | undefined;
  const mappingCount = edgeData?.mappings
    ? Object.keys(edgeData.mappings).length
    : 0;

  const [edgePath, labelX, labelY] = getBezierPath({
    sourceX,
    sourceY,
    targetX,
    targetY,
    sourcePosition,
    targetPosition,
  });

  return (
    <>
      <BaseEdge
        id={id}
        path={edgePath}
        className={`stroke-2 ${selected ? "stroke-primary" : "stroke-muted-foreground/40"}`}
      />
      {mappingCount > 0 && (
        <EdgeLabelRenderer>
          <div
            style={{
              position: "absolute",
              transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)`,
              pointerEvents: "all",
            }}
            className="rounded bg-background px-1.5 py-0.5 text-[10px] text-muted-foreground shadow-sm border"
          >
            {mappingCount} 个映射
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  );
}

export const DataMappingEdge = DataMappingEdgeComponent;
