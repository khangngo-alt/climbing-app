// The connection to Supabase, or null when .env.local has no address and key: then the
// app is only the demo. The key is meant to be public; supabase/schema.sql guards the data.
import { createClient } from '@supabase/supabase-js';

const { VITE_SUPABASE_URL: address, VITE_SUPABASE_ANON_KEY: key } = import.meta.env as Record<string, string | undefined>;

export const supabase = address && key ? createClient(address, key) : null;

/** For code that only runs with an account. */
export function client() {
  if (!supabase) throw new Error('No Supabase address and key');
  return supabase;
}

type Failure = { code?: string; status: number };

/** Tables, columns or functions are missing: supabase/schema.sql hasn't been run, or not since it last changed. */
export const notSetUp = ({ code = '' }: { code?: string }) => ['PGRST202', 'PGRST204', 'PGRST205', '42P01', '42883'].includes(code);

/** Worth trying again later: no connection, a busy server, or a login being renewed. */
export const passing = ({ code = '', status }: Failure) =>
  status === 0 || status >= 500 || status === 408 || status === 429 || code.startsWith('PGRST30') || notSetUp({ code });
