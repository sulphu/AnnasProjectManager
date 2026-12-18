// The Supabase client. Only created when .env.local (or the GitHub secrets) give a URL and publishable key.
import { createClient } from '@supabase/supabase-js';

const env = import.meta.env || {};
export const sb = env.VITE_SUPABASE_URL && env.VITE_SUPABASE_PUBLISHABLE_KEY
  ? createClient(env.VITE_SUPABASE_URL, env.VITE_SUPABASE_PUBLISHABLE_KEY)
  : null;