import { createClient, type SupabaseClient } from '@supabase/supabase-js'

const supabaseUrl = (process.env.NEXT_PUBLIC_SUPABASE_URL ?? '').trim()
const supabaseAnonKey = (process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? '').trim()

const isPlaceholderUrl =
  !supabaseUrl ||
  supabaseUrl.includes('your-project-ref') ||
  !supabaseUrl.startsWith('http')

const isPlaceholderKey =
  !supabaseAnonKey || supabaseAnonKey.includes('your-supabase-anon-key')

export const isSupabaseConfigured = !isPlaceholderUrl && !isPlaceholderKey

const isBrowser = typeof window !== 'undefined'

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: isBrowser,
        autoRefreshToken: isBrowser,
      },
    })
  : null
