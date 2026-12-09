import { BPS_INFO } from '../../lib/constants'

/**
 * Kop Surat Resmi BPS Kabupaten Kuantan Singingi.
 * Persis header1.xml kantor: logo emblem BPS murni (/logo-bps.png) tanpa teks di bawah logo,
 * dipasangkan dengan Century Gothic Bold "BADAN PUSAT STATISTIK" (20pt)
 * dan "KABUPATEN KUANTAN SINGINGI" (13pt wide-tracked) tanpa garis pembatas di bawah.
 */
export function KopSuratBps() {
  return (
    <header style={{ marginBottom: '20px' }}>
      <div className="flex items-center gap-5">
        <div
          style={{
            width: '108px',
            display: 'flex',
            justifyContent: 'center',
            alignItems: 'center',
            flexShrink: 0,
          }}
        >
          <img
            src={BPS_INFO.logoPath}
            alt="Logo Badan Pusat Statistik"
            style={{
              width: '102px',
              height: 'auto',
              objectFit: 'contain',
            }}
          />
        </div>
        <div className="text-left" style={{ paddingTop: '2px' }}>
          <div
            style={{
              fontFamily: '"Century Gothic", "Trebuchet MS", Arial, Helvetica, sans-serif',
              fontSize: '19.5pt',
              fontWeight: 700,
              letterSpacing: '0.015em',
              lineHeight: 1.12,
              color: '#000000',
            }}
          >
            {BPS_INFO.instansi}
          </div>
          <div
            style={{
              fontFamily: '"Century Gothic", "Trebuchet MS", Arial, Helvetica, sans-serif',
              fontSize: '12.5pt',
              fontWeight: 700,
              letterSpacing: '0.215em',
              lineHeight: 1.32,
              marginTop: '3px',
              color: '#000000',
            }}
          >
            {BPS_INFO.satker}
          </div>
        </div>
      </div>
    </header>
  )
}

/**
 * Footer Resmi BPS Kabupaten Kuantan Singingi — persis footer2.xml kantor:
 * Arial Narrow 9pt rata tengah, dengan URL Homepage bergaris bawah.
 */
export function FooterBps() {
  return (
    <footer
      className="doc-footer-official"
      style={{
        fontFamily: '"Arial Narrow", Arial, Helvetica, sans-serif',
        fontSize: '9pt',
        lineHeight: 1.35,
      }}
    >
      <div>{BPS_INFO.footerLine1}</div>
      <div>{BPS_INFO.footerLine2}</div>
      <div>
        <span>{BPS_INFO.footerHomepageLabel}</span>
        <span style={{ textDecoration: 'underline' }}>{BPS_INFO.footerHomepageUrl}</span>
        <span>&nbsp;&nbsp;{BPS_INFO.footerEmail}</span>
      </div>
    </footer>
  )
}
