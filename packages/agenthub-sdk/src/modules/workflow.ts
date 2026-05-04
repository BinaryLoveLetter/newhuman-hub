import { HttpClient } from "../http-client";
import type { WorkflowDefinition, PaginatedResponse } from "../types";

export class WorkflowModule {
  constructor(private http: HttpClient) {}

  async list(options?: {
    limit?: number;
    offset?: number;
  }): Promise<PaginatedResponse<WorkflowDefinition>> {
    return this.http.get("/api/workflows", options as Record<string, number>);
  }

  async get(workflowId: string): Promise<{ workflow: WorkflowDefinition }> {
    return this.http.get(`/api/workflows/${workflowId}`);
  }

  async create(data: {
    name: string;
    description: string;
    steps: Record<string, unknown>[];
    isTemplate?: boolean;
  }): Promise<{ workflow: WorkflowDefinition }> {
    return this.http.post("/api/workflows", data);
  }

  async update(workflowId: string, data: {
    name?: string;
    description?: string;
    steps?: Record<string, unknown>[];
  }): Promise<{ workflow: WorkflowDefinition }> {
    return this.http.patch(`/api/workflows/definition/${workflowId}`, data);
  }

  async delete(workflowId: string): Promise<{ message: string }> {
    return this.http.delete(`/api/workflows/definition/${workflowId}`);
  }

  async execute(workflowId: string, inputs?: Record<string, unknown>): Promise<{
    executionId: string;
    status: string;
    result?: Record<string, unknown>;
  }> {
    return this.http.post("/api/workflows/execute", { workflowId, inputs });
  }

  async listTemplates(options?: {
    category?: string;
    limit?: number;
  }): Promise<{ templates: WorkflowDefinition[] }> {
    return this.http.get("/api/workflows/templates", options as Record<string, string | number>);
  }
}
