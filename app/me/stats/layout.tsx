// Force dynamic rendering: this route relies on user/session data
// and Supabase client initialization, which must not run at build time.
export const dynamic = "force-dynamic";

export default function UserStatsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
