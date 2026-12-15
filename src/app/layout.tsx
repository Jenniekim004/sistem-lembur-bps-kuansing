import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import './globals.css'

export const metadata: Metadata = {
  title: 'SIJALUR — Sistem Informasi Jadwal & Administrasi Lembur | BPS Kabupaten Kuantan Singingi',
  description:
    'Sistem Informasi Jadwal & Administrasi Lembur (SIJALUR) Badan Pusat Statistik Kabupaten Kuantan Singingi — Absensi Lembur, Laporan PDF/Excel, Form Permintaan, SPKL, dan SPTPL.',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'default',
    title: 'SIJALUR',
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: '/logo-bps.png',
    shortcut: '/logo-bps.png',
    apple: '/logo-bps.png',
  },
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#E8EFF6' },
    { media: '(prefers-color-scheme: dark)', color: '#0C121D' },
  ],
}

const THEME_INIT_SCRIPT = `(function(){try{var p=localStorage.getItem('bps_lembur_theme_preference')||'auto';var h=new Date().getHours();var r=(p==='light'||p==='dark')?p:(h>=6&&h<18?'light':'dark');document.documentElement.setAttribute('data-theme',r);document.documentElement.style.colorScheme=r;}catch(e){}})();`

export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
