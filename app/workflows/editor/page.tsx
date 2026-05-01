"use client";

import { useCallback, useEffect, useMemo, useState, Suspense, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ReactFlow,
  Controls,
  MiniMap,
  Background,
  BackgroundVariant,
  addEdge,
  useNodesState,
  useEdgesState,
  type Connection,
  type Edge,
  type Node,
  type NodeTypes,
  type EdgeTypes,
  MarkerType,
} from "@xyflow/react";
import "@xyflow/react/dist/style.css";
import { useSupabase } from "@/lib/hooks/use-supabase";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { NavBar } from "@/components/nav-bar";
import { StepNode, type StepNodeData } from "@/components/workflow/step-node";
import { DataMappingEdge, type DataMappingEdgeData } from "@/components/workflow/data-mapping-edge";
import { StepPanel } from "@/components/workflow/step-panel";
import { Save, Play, Loader2, Plus, ArrowLeft, Undo2, Redo2 } from "lucide-react";
import type { UserRow } from "@/lib/connector/types";
import type { WorkflowStep, WorkflowConnection, OnFailureStrategy } from "@/lib/workflow/types";
import { createLogger } from "@/lib/observability/app-logger";

const log = createLogger("WorkflowEditorPage");

const nodeTypes: NodeTypes = {
  stepNode: StepNode,
};

const edgeTypes: EdgeTypes = {
  dataMapping: DataMappingEdge,
};

function stepToNode(step: WorkflowStep, index: number): Node {
  return {
    id: step.id,
    type: "stepNode",
    position: { x: 250, y: index * 150 },
    data: {
      ...step,
      label: step.name,
    } as StepNodeData,
  };
}

function connectionToEdge(conn: WorkflowConnection): Edge {
  return {
    id: `${conn.from}-${conn.to}`,
    source: conn.from,
    target: conn.to,
    type: "dataMapping",
    data: {
      mappings: conn.dataMapping,
    } as DataMappingEdgeData,
    markerEnd: { type: MarkerType.ArrowClosed },
  };
}

function createDefaultStep(stepNumber: number): WorkflowStep {
  return {
    id: `step_${stepNumber}`,
    name: `步骤 ${stepNumber}`,
    agentRequirement: { capabilities: [] },
    inputTemplate: "",
    timeout: 60,
    onFailure: "retry" as OnFailureStrategy,
    retryCount: 1,
  };
}

export default function WorkflowEditorPage() {
  return (
    <Suspense fallback={<div className="flex h-screen items-center justify-center"><Loader2 className="h-8 w-8 animate-spin" /></div>}>
      <WorkflowEditor />
    </Suspense>
  );
}

function WorkflowEditor() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const getSupabase = useSupabase();

  const [currentUser, setCurrentUser] = useState<UserRow | null>(null);
  const [workflowName, setWorkflowName] = useState("新工作流");
  const [workflowDescription, setWorkflowDescription] = useState("");
  const [workflowCategory, setWorkflowCategory] = useState("general");
  const [saving, setSaving] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [selectedStepId, setSelectedStepId] = useState<string | null>(null);

  const [nodes, setNodes, onNodesChange] = useNodesState<Node>([]);
  const [edges, setEdges, onEdgesChange] = useEdgesState<Edge>([]);

  const historyRef = useRef<{ nodes: Node[]; edges: Edge[] }[]>([]);
  const historyIndexRef = useRef(-1);
  const skipHistoryRef = useRef(false);

  const pushHistory = useCallback(() => {
    if (skipHistoryRef.current) {
      skipHistoryRef.current = false;
      return;
    }
    const snapshot = { nodes: [...nodes], edges: [...edges] };
    historyRef.current = historyRef.current.slice(0, historyIndexRef.current + 1);
    historyRef.current.push(snapshot);
    historyIndexRef.current = historyRef.current.length - 1;
    if (historyRef.current.length > 50) {
      historyRef.current.shift();
      historyIndexRef.current--;
    }
  }, [nodes, edges]);

  useEffect(() => {
    if (nodes.length > 0 || edges.length > 0) pushHistory();
  }, [nodes, edges, pushHistory]);

  const undo = useCallback(() => {
    if (historyIndexRef.current <= 0) return;
    historyIndexRef.current--;
    const snapshot = historyRef.current[historyIndexRef.current];
    skipHistoryRef.current = true;
    setNodes(snapshot.nodes);
    setEdges(snapshot.edges);
  }, [setNodes, setEdges]);

  const redo = useCallback(() => {
    if (historyIndexRef.current >= historyRef.current.length - 1) return;
    historyIndexRef.current++;
    const snapshot = historyRef.current[historyIndexRef.current];
    skipHistoryRef.current = true;
    setNodes(snapshot.nodes);
    setEdges(snapshot.edges);
  }, [setNodes, setEdges]);

  const canUndo = historyIndexRef.current > 0;
  const canRedo = historyIndexRef.current < historyRef.current.length - 1;

  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key === "z" && !e.shiftKey) {
        e.preventDefault();
        undo();
      }
      if ((e.ctrlKey || e.metaKey) && (e.key === "y" || (e.key === "z" && e.shiftKey))) {
        e.preventDefault();
        redo();
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [undo, redo]);

  const steps = useMemo<WorkflowStep[]>(() => {
    return nodes.map((node) => {
      const data = node.data as unknown as StepNodeData;
      return {
        id: data.id,
        name: data.name,
        agentRequirement: data.agentRequirement,
        inputTemplate: data.inputTemplate,
        timeout: data.timeout,
        onFailure: data.onFailure,
        retryCount: data.retryCount,
        fallbackRequirement: data.fallbackRequirement,
      };
    });
  }, [nodes]);

  const connections = useMemo<WorkflowConnection[]>(() => {
    return edges.map((edge) => ({
      from: edge.source,
      to: edge.target,
      dataMapping: (edge.data as DataMappingEdgeData)?.mappings ?? {},
    }));
  }, [edges]);

  const selectedStep = useMemo<WorkflowStep | null>(() => {
    if (!selectedStepId) return null;
    return steps.find((s) => s.id === selectedStepId) ?? null;
  }, [selectedStepId, steps]);

  useEffect(() => {
    const supabase = getSupabase();
    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.push("/auth/login");
        return;
      }
      const { data: userData } = await supabase
        .from("users")
        .select("*")
        .eq("id", user.id)
        .single();
      setCurrentUser(userData);

      const workflowId = searchParams.get("id");
      if (workflowId) {
        await loadWorkflow(workflowId);
      }
    }
    init();
  }, [router, getSupabase, searchParams]);

  async function loadWorkflow(id: string) {
    try {
      const res = await fetch(`/api/workflows/definition/${id}`);
      const data = await res.json();
      if (data.workflow) {
        const wf = data.workflow;
        setWorkflowName(wf.name);
        setWorkflowDescription(wf.description);
        setWorkflowCategory(wf.category);
        setNodes(wf.steps.map((s: WorkflowStep, i: number) => stepToNode(s, i)));
        setEdges(wf.connections.map((c: WorkflowConnection) => connectionToEdge(c)));
      }
    } catch (err) {
      log.error("加载工作流失败", err);
    }
  }

  const onConnect = useCallback(
    (params: Connection) => {
      const newEdge: Edge = {
        ...params,
        id: `${params.source}-${params.target}`,
        type: "dataMapping",
        data: { mappings: {} } as DataMappingEdgeData,
        markerEnd: { type: MarkerType.ArrowClosed },
      };
      setEdges((eds) => addEdge(newEdge, eds));
    },
    [setEdges]
  );

  const onNodeClick = useCallback((_: React.MouseEvent, node: Node) => {
    setSelectedStepId(node.id);
  }, []);

  const onPaneClick = useCallback(() => {
    setSelectedStepId(null);
  }, []);

  function handleAddStep() {
    const stepNumber = nodes.length + 1;
    const step = createDefaultStep(stepNumber);
    const node = stepToNode(step, stepNumber - 1);
    setNodes((nds) => [...nds, node]);
  }

  function handleStepChange(updated: WorkflowStep) {
    setNodes((nds) =>
      nds.map((n) => {
        if (n.id !== updated.id) return n;
        return {
          ...n,
          data: {
            ...n.data,
            ...updated,
            label: updated.name,
          } as StepNodeData,
        };
      })
    );
  }

  function handleStepDelete() {
    if (!selectedStepId) return;
    setNodes((nds) => nds.filter((n) => n.id !== selectedStepId));
    setEdges((eds) =>
      eds.filter((e) => e.source !== selectedStepId && e.target !== selectedStepId)
    );
    setSelectedStepId(null);
  }

  async function handleSave() {
    setSaving(true);
    try {
      const workflowId = searchParams.get("id");
      const payload = {
        name: workflowName,
        description: workflowDescription,
        category: workflowCategory,
        steps,
        connections,
        ...(workflowId ? { id: workflowId } : {}),
      };

      const res = await fetch(
        workflowId ? `/api/workflows/definition/${workflowId}` : "/api/workflows",
        {
          method: workflowId ? "PUT" : "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      );

      const data = await res.json();
      if (data.workflow && !workflowId) {
        window.history.replaceState(null, "", `/workflows/editor?id=${data.workflow.id}`);
      }
    } catch (err) {
      log.error("保存工作流失败", err);
    } finally {
      setSaving(false);
    }
  }

  async function handleExecute() {
    setExecuting(true);
    try {
      const workflowId = searchParams.get("id");
      if (!workflowId) {
        await handleSave();
      }
      const id = workflowId ?? new URLSearchParams(window.location.search).get("id");
      if (!id) return;

      const res = await fetch("/api/workflows/execute", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ workflowId: id }),
      });
      const data = await res.json();
      if (data.executionId) {
        router.push("/tasks");
      }
    } catch (err) {
      log.error("启动工作流失败", err);
    } finally {
      setExecuting(false);
    }
  }

  return (
    <div className="flex h-screen flex-col bg-background">
      <NavBar user={currentUser} />

      <div className="flex flex-1 overflow-hidden">
        <div className="flex flex-1 flex-col">
          <div className="flex items-center gap-3 border-b px-4 py-2">
            <Button variant="ghost" size="sm" className="gap-1" onClick={() => router.push("/workflows")}>
              <ArrowLeft className="h-4 w-4" />
              返回
            </Button>

            <Input
              value={workflowName}
              onChange={(e) => setWorkflowName(e.target.value)}
              className="h-8 w-48 text-sm"
              placeholder="工作流名称"
            />

            <Input
              value={workflowCategory}
              onChange={(e) => setWorkflowCategory(e.target.value)}
              className="h-8 w-24 text-sm"
              placeholder="分类"
            />

            <div className="flex-1" />

            <Button variant="ghost" size="sm" onClick={undo} disabled={!canUndo} title="撤销 (Ctrl+Z)">
              <Undo2 className="h-4 w-4" />
            </Button>
            <Button variant="ghost" size="sm" onClick={redo} disabled={!canRedo} title="重做 (Ctrl+Y)">
              <Redo2 className="h-4 w-4" />
            </Button>

            <Button variant="outline" size="sm" className="gap-1" onClick={handleAddStep}>
              <Plus className="h-4 w-4" />
              添加步骤
            </Button>

            <Button
              variant="outline"
              size="sm"
              className="gap-1"
              onClick={handleSave}
              disabled={saving}
            >
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              保存
            </Button>

            <Button
              size="sm"
              className="gap-1"
              onClick={handleExecute}
              disabled={executing || nodes.length === 0}
            >
              {executing ? <Loader2 className="h-4 w-4 animate-spin" /> : <Play className="h-4 w-4" />}
              执行
            </Button>
          </div>

          <div className="flex-1">
            <ReactFlow
              nodes={nodes}
              edges={edges}
              onNodesChange={onNodesChange}
              onEdgesChange={onEdgesChange}
              onConnect={onConnect}
              onNodeClick={onNodeClick}
              onPaneClick={onPaneClick}
              nodeTypes={nodeTypes}
              edgeTypes={edgeTypes}
              fitView
              fitViewOptions={{ padding: 0.2 }}
              deleteKeyCode="Delete"
            >
              <Controls />
              <MiniMap
                nodeStrokeWidth={3}
                zoomable
                pannable
              />
              <Background variant={BackgroundVariant.Dots} gap={16} size={1} />
            </ReactFlow>
          </div>
        </div>

        {selectedStep && (
          <StepPanel
            step={selectedStep}
            onChange={handleStepChange}
            onClose={() => setSelectedStepId(null)}
            onDelete={handleStepDelete}
          />
        )}
      </div>
    </div>
  );
}
