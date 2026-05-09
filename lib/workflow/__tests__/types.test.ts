import { describe, it, expect } from "vitest";
import {
  workflowRowToDefinition,
  executionRowToExecution,
  createEmptyStepResult,
  extractOutputFromReply,
} from "../types";
import type { AgentReply } from "@/lib/connector/types";
import type { WorkflowRow, WorkflowExecutionRow } from "../types";

describe("workflowRowToDefinition", () => {
  it("should convert snake_case row to camelCase definition", () => {
    const row: WorkflowRow = {
      id: "wf-1",
      name: "Test Workflow",
      description: "A test",
      steps: [],
      connections: [],
      category: "general",
      is_template: true,
      created_by: "user-1",
      created_at: "2024-01-01",
      updated_at: "2024-01-02",
    };

    const def = workflowRowToDefinition(row);
    expect(def.id).toBe("wf-1");
    expect(def.isTemplate).toBe(true);
    expect(def.createdBy).toBe("user-1");
    expect(def.createdAt).toBe("2024-01-01");
    expect(def.updatedAt).toBe("2024-01-02");
  });

  it("should handle null created_by", () => {
    const row: WorkflowRow = {
      id: "wf-2",
      name: "No Creator",
      description: "",
      steps: [],
      connections: [],
      category: "general",
      is_template: false,
      created_by: null,
      created_at: "2024-01-01",
      updated_at: "2024-01-01",
    };

    const def = workflowRowToDefinition(row);
    expect(def.createdBy).toBeNull();
  });
});

describe("executionRowToExecution", () => {
  it("should convert snake_case row to camelCase execution", () => {
    const row: WorkflowExecutionRow = {
      id: "exec-1",
      workflow_id: "wf-1",
      task_id: "task-1",
      status: "running",
      current_step: "step_1",
      step_results: {},
      error: null,
      started_at: "2024-01-01",
      completed_at: null,
    };

    const exec = executionRowToExecution(row);
    expect(exec.id).toBe("exec-1");
    expect(exec.workflowId).toBe("wf-1");
    expect(exec.taskId).toBe("task-1");
    expect(exec.currentStep).toBe("step_1");
    expect(exec.completedAt).toBeNull();
  });

  it("should preserve step results", () => {
    const stepResult = {
      stepId: "step_1",
      status: "completed" as const,
      output: "done",
      agentId: "agent-1",
      durationMs: 100,
      retryCount: 0,
      error: null,
      startedAt: "2024-01-01",
      completedAt: "2024-01-01",
    };

    const row: WorkflowExecutionRow = {
      id: "exec-2",
      workflow_id: "wf-1",
      task_id: null,
      status: "completed",
      current_step: null,
      step_results: { step_1: stepResult },
      error: null,
      started_at: "2024-01-01",
      completed_at: "2024-01-01",
    };

    const exec = executionRowToExecution(row);
    expect(exec.stepResults.step_1.output).toBe("done");
  });
});

describe("createEmptyStepResult", () => {
  it("should create a pending step result", () => {
    const result = createEmptyStepResult("step_1");
    expect(result.stepId).toBe("step_1");
    expect(result.status).toBe("pending");
    expect(result.output).toBe("");
    expect(result.agentId).toBeNull();
    expect(result.durationMs).toBe(0);
    expect(result.retryCount).toBe(0);
    expect(result.error).toBeNull();
    expect(result.startedAt).toBeNull();
    expect(result.completedAt).toBeNull();
  });
});

describe("extractOutputFromReply", () => {
  it("should extract content from reply", () => {
    const reply: AgentReply = { agentId: "agent-1", content: "Hello world", messageType: "text" };
    expect(extractOutputFromReply(reply)).toBe("Hello world");
  });

  it("should return empty string for missing content", () => {
    const reply = { agentId: "agent-1", messageType: "text" } as AgentReply;
    expect(extractOutputFromReply(reply)).toBe("");
  });
});
