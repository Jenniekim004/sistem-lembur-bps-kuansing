import { BPS_INFO } from '@shared/constants'
import { formatPermintaanDatesWord, formatTanggalIndonesia } from '@backend/services/overtime'
import type { KepalaBpsInfo, PermintaanLembur } from '@shared/types'

interface PermintaanLemburPrintProps {
  permintaan: PermintaanLembur
  kepalaBps?: KepalaBpsInfo
}

/**
 * Persis Form_lembur_2026_-_TU___2026.docx:
 * - Font Calibri, Judul 14pt Bold, isi 11pt
 * - Satu kotak bingkai luar, TANPA garis vertikal tengah sama sekali
 * - Hanya 2 garis horizontal di dalam kotak: tipis di bawah judul & tegas di bawah Kepada Yth / Dari
 * - Tanda tangan 2 kolom RATA TENGAH, nama bergaris bawah (tanpa bold) + NIP di bawahnya
 */
export function PermintaanLemburPrint({ permintaan, kepalaBps }: PermintaanLemburPrintProps) {
  const kepala = kepalaBps ?? BPS_INFO.kepalaBps
  const isSingleEmployee = permintaan.pegawai_list.length <= 1
  const tanggalPhrase = formatPermintaanDatesWord(
    permintaan.tanggal_list,
    permintaan.tanggal_mulai,
    permintaan.tanggal_selesai
  )

  return (
    <article
      className="a4-paper"
      style={{
        fontFamily: 'Calibri, "Segoe UI", Arial, Helvetica, sans-serif',
        fontSize: '11pt',
        lineHeight: 1.48,
      }}
    >
      <div
        style={{
          border: '1px solid #000000',
          borderTop: '1.5px solid #000000',
          backgroundColor: '#FFFFFF',
        }}
      >
        {/* Row 1: FORM PERMINTAAN LEMBUR */}
        <div
          style={{
            borderBottom: '1px solid #000000',
            padding: '12px 16px 22px 16px',
            textAlign: 'center',
            fontWeight: 700,
            fontSize: '14pt',
            letterSpacing: '0.01em',
          }}
        >
          FORM PERMINTAAN LEMBUR
        </div>

        {/* Row 2: Kepada Yth & Dari (TANPA garis vertikal tengah, garis horizontal tegas di bawah) */}
        <div
          style={{
            borderBottom: '1.5px solid #000000',
            padding: '10px 14px',
          }}
        >
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <tbody>
              <tr>
                <td style={{ width: '21%', padding: '5px 4px', verticalAlign: 'top' }}>
                  Kepada Yth
                </td>
                <td style={{ width: '79%', padding: '5px 4px', verticalAlign: 'top' }}>
                  : {BPS_INFO.kepalaBps.jabatan}
                </td>
              </tr>
              <tr>
                <td style={{ padding: '5px 4px', verticalAlign: 'top' }}>Dari</td>
                <td style={{ padding: '5px 4px', verticalAlign: 'top' }}>: {permintaan.dari}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Row 3-5: Isi Surat + Penutup + Tanda Tangan di dalam satu kotak tanpa garis pemisah */}
        <div style={{ padding: '14px 16px 26px 16px' }}>
          <p style={{ margin: '0 0 18px 0', paddingLeft: '48px' }}>
            Dengan ini diberitahukan bahwa pegawai atas nama:
          </p>

          <table style={{ width: '100%', borderCollapse: 'collapse', marginBottom: '48px' }}>
            <tbody>
              <tr>
                <td style={{ width: '21%', padding: '7px 4px', verticalAlign: 'top' }}>Nama</td>
                <td style={{ width: '79%', padding: '7px 4px', verticalAlign: 'top' }}>
                  {isSingleEmployee ? (
                    <span>: {permintaan.pegawai_list[0]?.nama ?? '—'}</span>
                  ) : (
                    <div className="flex gap-1.5">
                      <span>:</span>
                      <ol className="m-0 list-decimal pl-5">
                        {permintaan.pegawai_list.map((p) => (
                          <li key={p.id}>{p.nama}</li>
                        ))}
                      </ol>
                    </div>
                  )}
                </td>
              </tr>
              <tr>
                <td style={{ padding: '7px 4px', verticalAlign: 'top' }}>Pada tanggal</td>
                <td style={{ padding: '7px 4px', verticalAlign: 'top' }}>: {tanggalPhrase}</td>
              </tr>
              <tr>
                <td style={{ padding: '7px 4px', verticalAlign: 'top' }}>Kegiatan</td>
                <td
                  style={{
                    padding: '7px 4px',
                    verticalAlign: 'top',
                    whiteSpace: 'pre-line',
                  }}
                >
                  <div className="flex gap-1.5">
                    <span>:</span>
                    <span>{permintaan.kegiatan}</span>
                  </div>
                </td>
              </tr>
              <tr>
                <td style={{ padding: '7px 4px', verticalAlign: 'top' }}>Alasan</td>
                <td
                  style={{
                    padding: '7px 4px',
                    verticalAlign: 'top',
                    whiteSpace: 'pre-line',
                  }}
                >
                  <div className="flex gap-1.5">
                    <span>:</span>
                    <span>{permintaan.alasan}</span>
                  </div>
                </td>
              </tr>
            </tbody>
          </table>

          <p style={{ margin: '0 0 36px 0', paddingLeft: '48px' }}>
            Demikian, atas perhatiannya diucapkan terima kasih.
          </p>

          {/* Blok Tanda Tangan 2 Kolom RATA TENGAH persis screenshot Word */}
          <div
            className="avoid-break grid grid-cols-2 gap-6"
            style={{ fontSize: '10.8pt', lineHeight: 1.45, textAlign: 'center' }}
          >
            <div>
              <div>Mengetahui,</div>
              <div>{BPS_INFO.kepalaBps.jabatan}</div>
              <div style={{ height: '88px' }} />
              <div style={{ textDecoration: 'underline' }}>{kepala.nama}</div>
              <div>NIP. {kepala.nip}</div>
            </div>

            <div>
              <div>
                {BPS_INFO.kota}, {formatTanggalIndonesia(permintaan.tanggal_form)}
              </div>
              <div>{permintaan.dari}</div>
              <div style={{ height: '88px' }} />
              <div style={{ textDecoration: 'underline' }}>{permintaan.penandatangan_nama}</div>
              <div>NIP. {permintaan.penandatangan_nip}</div>
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}
