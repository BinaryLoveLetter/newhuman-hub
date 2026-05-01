import type { Database } from "./database.types";

type TableNames = keyof Database["public"]["Tables"];

export function insertData<T extends TableNames>(
  table: T,
  data: Database["public"]["Tables"][T]["Insert"]
): never {
  return data as never;
}

export function insertDataBatch<T extends TableNames>(
  table: T,
  data: Database["public"]["Tables"][T]["Insert"][]
): never {
  return data as never;
}

export function updateData<T extends TableNames>(
  table: T,
  data: Database["public"]["Tables"][T]["Update"]
): never {
  return data as never;
}

export function rpcParams<P extends Record<string, unknown>>(params: P): never {
  return params as never;
}

export type { TableNames };
