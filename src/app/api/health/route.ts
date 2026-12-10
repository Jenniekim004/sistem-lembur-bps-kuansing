import { NextResponse } from 'next/server'
import { BPS_INFO } from '@shared/constants'

export const dynamic = 'force-dynamic'

export function GET() {
  const supabaseUrl =
    process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL || ''
  const supabaseAnonKey =
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || ''

  return NextResponse.json({
    status: 'ok',
    framework: 'Next.js App Router',
    app: BPS_INFO.appName,
    fullName: BPS_INFO.appFullName,
    satker: BPS_INFO.satkerFull,
    supabaseConfigured: Boolean(
      supabaseUrl.startsWith('http') &&
        !supabaseUrl.includes('your-project-ref') &&
        supabaseAnonKey &&
        !supabaseAnonKey.includes('your-supabase-anon-key')
    ),
    timestamp: new Date().toISOString(),
  })
}
