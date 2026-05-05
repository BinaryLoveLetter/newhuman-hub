import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import type { AdminCheckResult } from "@/lib/middleware/admin-auth";

export async function getSupabaseClient(adminCheck: AdminCheckResult) {
  if (adminCheck.useAdminClient) {
    return createAdminClient();
  }
  return await createClient();
}
