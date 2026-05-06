import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AdminCheckResult } from "@/lib/middleware/admin-auth";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";

export type HubSupabaseClient = SupabaseClient<Database>;

export async function getSupabaseClient(adminCheck: AdminCheckResult): Promise<HubSupabaseClient> {
  if (adminCheck.useAdminClient) {
    return createAdminClient() as unknown as HubSupabaseClient;
  }
  return (await createClient()) as unknown as HubSupabaseClient;
}
