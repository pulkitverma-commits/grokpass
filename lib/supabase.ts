import { createClient, SupabaseClient, type Session } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_TOPSHELF_COMMUNITY_QA === '1' && typeof window !== 'undefined'
  ? window.location.origin : process.env.NEXT_PUBLIC_SUPABASE_URL || '';
const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '';

export const supabase: SupabaseClient | null = (url && key)
  ? createClient(url, key, {
      auth: {
        // OAuth and email confirmation links return an authorization code. Keep the
        // verifier in the browser and exchange that code in /auth/callback instead of
        // relying on implicit URL handling on whichever page the provider returns to.
        flowType: 'pkce',
        detectSessionInUrl: false,
        persistSession: true,
        autoRefreshToken: true,
      },
    })
  : null;

/** The account behind a session, ignoring Secret Chat guest (anonymous) sessions. */
export function accountUser(session: Session | null | undefined) {
  const u = session?.user;
  return u && !u.is_anonymous ? u : null;
}
