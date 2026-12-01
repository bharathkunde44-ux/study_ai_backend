import { createClient } from '@supabase/supabase-js';

// Load environment variables for server-side Supabase client
// Note: In our .env, we have VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
// These are exposed to the frontend, but we can still use them in the server
const supabaseUrl = (process.env.VITE_SUPABASE_URL as string) || 'https://your-supabase-project-id.supabase.co';
const supabaseAnonKey = (process.env.VITE_SUPABASE_ANON_KEY as string) || 'your-supabase-anon-key-here';

// For server-side operations that require higher privileges (like writing vectors),
// we should ideally use a service role key. However, for now, we'll use the anon key
// and rely on row-level security if needed. In a production setup, you would
// set up a service role key and use it for server-side operations.
// For this MVP, we'll use the anon key and assume the table is accessible.
// Note: This is not ideal for production but allows us to proceed without modifying
// the existing supabase.ts file which is frontend-specific.
export const supabaseServer = createClient(supabaseUrl, supabaseAnonKey, {
  auth: {
    persistSession: false, // We don't need to persist session on the server
    autoRefreshToken: false,
    detectSessionInUrl: false,
  },
});

export const isSupabaseConfigured = () => {
  // Require explicit opt-in via SUPABASE_RAG_ENABLED=true to use Supabase for vector storage.
  // This prevents failures when the pgvector migration hasn't been applied yet.
  if (process.env.SUPABASE_RAG_ENABLED !== 'true') {
    return false;
  }
  return (
    Boolean(process.env.VITE_SUPABASE_URL) &&
    Boolean(process.env.VITE_SUPABASE_ANON_KEY) &&
    !(process.env.VITE_SUPABASE_URL as string).includes('your-supabase-project')
  );
};

// We don't need Edge Function URL for the vector store operations, but we can keep it if needed
export const getEdgeFunctionUrl = (functionName: string = 'ask-ai'): string => {
  const url = (process.env.VITE_SUPABASE_URL as string).replace(/\/$/, '');
  return `${url}/functions/v1/${functionName}`;
};