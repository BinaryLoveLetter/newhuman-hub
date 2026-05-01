// ============================================================
// Phase 3: Agent 权限管理模块
// 负责：权限检查、授予、撤销、列表查询
// 预定义权限：send_message / read_messages / bid_task /
//   join_group / send_file / manage_workflow / access_payment
// ============================================================

import { createClient as createServerClient } from "@/lib/supabase/server";
import type { TablesInsert, TablesRow } from "@/lib/supabase/database.types";
import { insertData, insertDataBatch } from "@/lib/supabase/typed-client";

/** 预定义权限名称 */
export const PERMISSIONS = {
  SEND_MESSAGE: "send_message",
  READ_MESSAGES: "read_messages",
  BID_TASK: "bid_task",
  JOIN_GROUP: "join_group",
  SEND_FILE: "send_file",
  MANAGE_WORKFLOW: "manage_workflow",
  ACCESS_PAYMENT: "access_payment",
} as const;

export type PermissionName = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

/** 权限作用域 */
export type PermissionScope = "global" | "group" | "task";

/** 权限记录 */
export interface PermissionRecord {
  id: string;
  agentId: string;
  permission: string;
  scope: PermissionScope;
  resourceId: string | null;
  grantedBy: string | null;
  createdAt: string;
}

/** 权限检查结果 */
export interface PermissionCheckResult {
  allowed: boolean;
  permission: string;
  scope: PermissionScope;
  reason?: string;
}

export class PermissionManager {
  /** 检查 Agent 是否有指定权限 */
  async checkPermission(
    agentId: string,
    permission: string,
    scope: PermissionScope = "global",
    resourceId?: string
  ): Promise<PermissionCheckResult> {
    const supabase = await createServerClient();

    let query = supabase
      .from("agent_permissions")
      .select("*")
      .eq("agent_id", agentId)
      .eq("permission", permission);

    if (resourceId) {
      query = query.eq("resource_id", resourceId);
    }

    const { data, error } = await query;

    if (error || !data || data.length === 0) {
      return {
        allowed: false,
        permission,
        scope,
        reason: `Agent ${agentId} 没有权限 ${permission}`,
      };
    }

    const records = data as TablesRow<"agent_permissions">[];

    const globalPerm = records.find((p) => p.scope === "global");
    if (globalPerm) {
      return { allowed: true, permission, scope: "global" };
    }

    const scopedPerm = records.find(
      (p) => p.scope === scope && (!resourceId || p.resource_id === resourceId)
    );

    if (scopedPerm) {
      return { allowed: true, permission, scope };
    }

    return {
      allowed: false,
      permission,
      scope,
      reason: `Agent ${agentId} 在 ${scope} 作用域内没有权限 ${permission}`,
    };
  }

  /** 授予 Agent 权限 */
  async grantPermission(
    agentId: string,
    permission: string,
    scope: PermissionScope = "global",
    resourceId?: string,
    grantedBy?: string
  ): Promise<PermissionRecord> {
    const supabase = await createServerClient();

    const { data, error } = await supabase
      .from("agent_permissions")
      .insert(insertData("agent_permissions", {
        agent_id: agentId,
        permission,
        scope,
        resource_id: resourceId || null,
        granted_by: grantedBy || null,
      }))
      .select()
      .single();

    if (error || !data) {
      throw new Error(`授予权限失败: ${error?.message}`);
    }

    return this.mapRecord(data);
  }

  /** 撤销 Agent 权限 */
  async revokePermission(
    agentId: string,
    permission: string,
    scope?: PermissionScope
  ): Promise<void> {
    const supabase = await createServerClient();

    let query = supabase
      .from("agent_permissions")
      .delete()
      .eq("agent_id", agentId)
      .eq("permission", permission);

    if (scope) {
      query = query.eq("scope", scope);
    }

    const { error } = await query;

    if (error) {
      throw new Error(`撤销权限失败: ${error.message}`);
    }
  }

  /** 列出 Agent 所有权限 */
  async listPermissions(agentId: string): Promise<PermissionRecord[]> {
    const supabase = await createServerClient();

    const { data, error } = await supabase
      .from("agent_permissions")
      .select("*")
      .eq("agent_id", agentId)
      .order("created_at", { ascending: true });

    if (error || !data) return [];

    return data.map((r) => this.mapRecord(r));
  }

  /** 检查 Agent 是否有任一指定权限 */
  async hasAnyPermission(
    agentId: string,
    permissions: string[]
  ): Promise<boolean> {
    for (const permission of permissions) {
      const result = await this.checkPermission(agentId, permission);
      if (result.allowed) return true;
    }
    return false;
  }

  /** 批量授予权限 */
  async grantMultiplePermissions(
    agentId: string,
    permissions: string[],
    scope: PermissionScope = "global",
    grantedBy?: string
  ): Promise<void> {
    const supabase = await createServerClient();

    const inserts = permissions.map((permission) => ({
      agent_id: agentId,
      permission,
      scope,
      granted_by: grantedBy || null,
    }));

    const { error } = await supabase
      .from("agent_permissions")
      .insert(insertDataBatch("agent_permissions", inserts));

    if (error) {
      throw new Error(`批量授予权限失败: ${error.message}`);
    }
  }

  /** 映射数据库行到 PermissionRecord */
  private mapRecord(row: TablesRow<"agent_permissions">): PermissionRecord {
    return {
      id: row.id,
      agentId: row.agent_id,
      permission: row.permission,
      scope: row.scope as PermissionScope,
      resourceId: row.resource_id,
      grantedBy: row.granted_by,
      createdAt: row.created_at,
    };
  }
}

/** 全局单例权限管理器 */
export const permissionManager = new PermissionManager();
