import { createClient } from '@supabase/supabase-js';

const rawUrl = import.meta.env.VITE_SUPABASE_URL || '';
const rawKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

const supabaseUrl = String(rawUrl).replace(/^["']|["']$/g, '').trim();
const supabaseAnonKey = String(rawKey).replace(/^["']|["']$/g, '').trim();

const esUrlValida = /^https?:\/\//i.test(supabaseUrl);

export const supabase =
  esUrlValida && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true
        }
      })
    : null;