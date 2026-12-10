import { BPS_INFO } from '@shared/constants'
import {
  buildLaporanActivityRows,
  formatHariTanggalIndonesia,
  formatMultipleDatesExcel,
  formatTanggalIndonesia,
} from '@backend/services/overtime'
import type { KepalaBpsInfo, LaporanLembur } from '@shared/types'

interface LaporanLemburPrintProps {
  laporan?: LaporanLembur
  laporanList?: LaporanLembur[]
  kepalaBps?: KepalaBpsInfo
}

/**
 * Persis format Excel Laporan_Lembur_2025.xlsx (Screenshot 6 & 7):
 * - Satu bingkai luar tipis yang menyatukan Judul + A + B + C + D
 * - Seluruh judul seksi (A., B., C., D.) RATA TENGAH & bergaris pembatas atas-bawah
 * - Tabel header putih polos dengan baris nomor kolom (1)-(5)
 * - Area C. DOKUMENTASI LEMBUR putih lega tanpa kotak kaku di sekeliling foto
 * - D. PENGESAHAN LAPORAN LEMBUR rata tengah kiri & kanan di dalam bingkai luar
 */
export function LaporanLemburPrint({ laporan, laporanList, kepalaBps }: LaporanLemburPrintProps) {
  const kepala = kepalaBps ?? BPS_INFO.kepalaBps
  const items =
    laporanList && laporanList.length > 0
      ? [...laporanList].sort((a, b) => a.tanggal.localeCompare(b.tanggal))
      : laporan
        ? [laporan]
        : []

  if (items.length === 0) return null

  const primary = items[0]
  const jadwalLabel = formatMultipleDatesExcel(items.map((i) => i.tanggal))

  return (
    <article
      className="a4-paper"
      style={{
        fontFamily: 'Calibri, "Segoe UI", Arial, Helvetica, sans-serif',
        fontSize: '10pt',
        lineHeight: 1.38,
      }}
    >
      <div style={{ border: '1px solid #000000', backgroundColor: '#FFFFFF' }}>
        {/* ROW 1: LAPORAN HASIL LEMBUR */}
        <div
          style={{
            borderBottom: '1px solid #000000',
            padding: '10px 8px',
            textAlign: 'center',
            fontWeight: 700,
            fontSize: '12pt',
          }}
        >
          LAPORAN HASIL LEMBUR
        </div>

        {/* ROW 2: A. INFORMASI UMUM (Rata Tengah) */}
        <div
          style={{
            borderBottom: '1px solid #000000',
            padding: '5px 8px',
            textAlign: 'center',
            fontWeight: 700,
            fontSize: '10.2pt',
          }}
        >
          A. INFORMASI UMUM
        </div>

        {/* ROW 3-4: 4-Item Informasi Umum Grid (tanpa garis vertikal antara nomor & label) */}
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.5pt' }}>
          <tbody>
            <tr>
              <td
                style={{
                  width: '4%',
                  padding: '8px 2px 8px 6px',
                  verticalAlign: 'middle',
                  borderBottom: '1px solid #000000',
                }}
              >
                1.
              </td>
              <td
                style={{
                  width: '18%',
                  padding: '8px 6px',
                  verticalAlign: 'middle',
                  borderRight: '1px solid #000000',
                  borderBottom: '1px solid #000000',
                }}
              >
                Pemberi Tugas Lembur
              </td>
              <td
                style={{
                  width: '26%',
                  padding: '8px 6px',
                  verticalAlign: 'middle',
                  borderRight: '1px solid #000000',
                  borderBottom: '1px solid #000000',
                }}
              >
                {BPS_INFO.kepalaBps.jabatan}
              </td>
              <td
                style={{
                  width: '4%',
                  padding: '8px 2px 8px 6px',
                  verticalAlign: 'middle',
                  borderBottom: '1px solid #000000',
                }}
              >
                3.
              </td>
              <td
                style={{
                  width: '24%',
                  padding: '8px 6px',
                  verticalAlign: 'middle',
                  borderRight: '1px solid #000000',
                  borderBottom: '1px solid #000000',
                }}
              >
                Program/Kegiatan/Output /Komponen/Akun yang membiayai
              </td>
              <td
                style={{
                  width: '24%',
                  padding: '8px 6px',
                  verticalAlign: 'middle',
                  borderBottom: '1px solid #000000',
                  wordBreak: 'break-word',
                }}
              >
                {primary.kode_akun}
              </td>
            </tr>
            <tr>
              <td
                style={{
                  padding: '7px 2px 7px 6px',
                  verticalAlign: 'middle',
                  borderBottom: '1px solid #000000',
                }}
              >
                2.
              </td>
              <td
                style={{
                  padding: '7px 6px',
                  verticalAlign: 'middle',
                  borderRight: '1px solid #000000',
                  borderBottom: '1px solid #000000',
                }}
              >
                Pelaksana Lembur
              </td>
              <td
                style={{
                  padding: '7px 6px',
                  verticalAlign: 'middle',
                  borderRight: '1px solid #000000',
                  borderBottom: '1px solid #000000',
                }}
              >
                {primary.nama_pegawai}
              </td>
              <td
                style={{
                  padding: '7px 2px 7px 6px',
                  verticalAlign: 'middle',
                  borderBottom: '1px solid #000000',
                }}
              >
                4.
              </td>
              <td
                style={{
                  padding: '7px 6px',
                  verticalAlign: 'middle',
                  borderRight: '1px solid #000000',
                  borderBottom: '1px solid #000000',
                }}
              >
                Jadwal Lembur
              </td>
              <td
                style={{
                  padding: '7px 6px',
                  verticalAlign: 'middle',
                  borderBottom: '1px solid #000000',
                }}
              >
                {jadwalLabel}
              </td>
            </tr>
          </tbody>
        </table>

        {/* ROW 5: Blank Spacer Strip inside outer box */}
        <div style={{ height: '14px', borderBottom: '1px solid #000000' }} />

        {/* ROW 6: B. URAIAN KEGIATAN DAN RESUME HASIL LEMBUR (Rata Tengah) */}
        <div
          style={{
            borderBottom: '1px solid #000000',
            padding: '5px 8px',
            textAlign: 'center',
            fontWeight: 700,
            fontSize: '10.2pt',
          }}
        >
          B. URAIAN KEGIATAN DAN RESUME HASIL LEMBUR
        </div>

        {/* ROW 7+: Tabel (1)-(5) Putih Polos persis Excel Laporan (6) */}
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '9.5pt' }}>
          <thead>
            <tr>
              <th
                style={{
                  width: '5%',
                  borderRight: '1px solid #000000',
                  borderBottom: '1px solid #000000',
                  padding: '5px 4px',
                  textAlign: 'center',
                  fontWeight: 400,
                }}
              >
                No
              </th>
              <th
                style={{
                  width: '21%',
                  borderRight: '1px solid #000000',
                  borderBottom: '1px solid #000000',
                  padding: '5px 4px',
                  textAlign: 'center',
                  fontWeight: 400,
                }}
              >
                Hari/Tanggal/Waktu
              </th>
              <th
                style={{
                  width: '32%',
                  borderRight: '1px solid #000000',
                  borderBottom: '1px solid #000000',
                  padding: '5px 4px',
                  textAlign: 'center',
                  fontWeight: 400,
                }}
              >
                Uraian Kegiatan
              </th>
              <th
                style={{
                  width: '27%',
                  borderRight: '1px solid #000000',
                  borderBottom: '1px solid #000000',
                  padding: '5px 4px',
                  textAlign: 'center',
                  fontWeight: 400,
                }}
              >
                Output yang Dicapai
              </th>
              <th
                style={{
                  width: '15%',
                  borderBottom: '1px solid #000000',
                  padding: '5px 4px',
                  textAlign: 'center',
                  fontWeight: 400,
                }}
              >
                Keterangan
              </th>
            </tr>
            <tr>
              {['(1)', '(2)', '(3)', '(4)', '(5)'].map((num, idx) => (
                <th
                  key={num}
                  style={{
                    borderRight: idx < 4 ? '1px solid #000000' : undefined,
                    borderBottom: '1px solid #000000',
                    padding: '2px 4px',
                    textAlign: 'center',
                    fontWeight: 400,
                    fontSize: '8pt',
                  }}
                >
                  {num}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((lap, lapIdx) => {
              const rows = buildLaporanActivityRows(lap)
              return (
                <FragmentGroup
                  key={lap.id}
                  number={lapIdx + 1}
                  dateHeading={formatHariTanggalIndonesia(lap.tanggal)}
                  rows={rows}
                  hasTopDivider={lapIdx > 0}
                />
              )
            })}
          </tbody>
        </table>

        {/* C. DOKUMENTASI LEMBUR (Rata Tengah, Ruang Foto Lega Bersih) */}
        <div
          style={{
            borderTop: '1px solid #000000',
            borderBottom: '1px solid #000000',
            padding: '5px 8px',
            textAlign: 'center',
            fontWeight: 700,
            fontSize: '10.2pt',
          }}
        >
          C. DOKUMENTASI LEMBUR
        </div>

        <div style={{ padding: '8px 20px 18px 20px' }}>
          <div className="space-y-5">
            {items.map((lap) => (
              <div key={lap.id} className="avoid-break">
                <div
                  style={{
                    textAlign: 'center',
                    fontSize: '10pt',
                    fontWeight: 700,
                    marginBottom: '12px',
                  }}
                >
                  Tanggal {formatTanggalIndonesia(lap.tanggal)}
                </div>

                {lap.foto_urls.length > 0 ? (
                  <div className="grid grid-cols-2 gap-x-8 gap-y-5">
                    {lap.foto_urls.map((url, idx) => (
                      <div
                        key={`${lap.id}-${idx}`}
                        style={{
                          width: '100%',
                          height: '175px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                          backgroundColor: '#FFFFFF',
                        }}
                      >
                        <img
                          src={url}
                          alt={`Foto ${idx + 1} - ${lap.tanggal}`}
                          style={{
                            maxWidth: '100%',
                            maxHeight: '100%',
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                          }}
                        />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-x-8 gap-y-5">
                    {['Foto 1', 'Foto 2'].map((label) => (
                      <div
                        key={label}
                        style={{
                          border: '1px dashed #666666',
                          height: '165px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontSize: '9.5pt',
                        }}
                      >
                        {label}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* D. PENGESAHAN LAPORAN LEMBUR (Rata Tengah, di dalam bingkai luar) */}
        <div
          className="avoid-break"
          style={{
            borderTop: '1px solid #000000',
          }}
        >
          <div
            style={{
              borderBottom: '1px solid #000000',
              padding: '5px 8px',
              textAlign: 'center',
              fontWeight: 700,
              fontSize: '10.2pt',
            }}
          >
            D. PENGESAHAN LAPORAN LEMBUR
          </div>

          <div
            className="grid grid-cols-2 gap-8"
            style={{ padding: '8px 18px 12px 18px', fontSize: '10pt', lineHeight: 1.4 }}
          >
            <div className="text-center">
              <div>Mengetahui :</div>
              <div>{BPS_INFO.kepalaBps.jabatan}</div>
              <div>Pemberi Tugas</div>
              <div style={{ height: '58px' }} />
              <div style={{ fontWeight: 700, textDecoration: 'underline' }}>{kepala.nama}</div>
              <div>NIP. {kepala.nip}</div>
            </div>

            <div className="text-center">
              <div>Pelaksana Lembur</div>
              <div>&nbsp;</div>
              <div>&nbsp;</div>
              <div style={{ height: '58px' }} />
              <div style={{ fontWeight: 700, textDecoration: 'underline' }}>
                {primary.nama_pegawai}
              </div>
              <div>NIP. {primary.nip_pegawai}</div>
            </div>
          </div>
        </div>
      </div>
    </article>
  )
}

function FragmentGroup({
  number,
  dateHeading,
  rows,
  hasTopDivider,
}: {
  number: number
  dateHeading: string
  rows: ReturnType<typeof buildLaporanActivityRows>
  hasTopDivider: boolean
}) {
  return (
    <>
      <tr style={{ borderTop: hasTopDivider ? '1px solid #000000' : undefined }}>
        <td style={{ textAlign: 'center', padding: '5px 4px', verticalAlign: 'middle' }}>
          {number}
        </td>
        <td style={{ padding: '5px 6px', verticalAlign: 'middle' }}>{dateHeading}</td>
        <td style={{ padding: '5px 6px' }} />
        <td style={{ padding: '5px 6px' }} />
        <td style={{ padding: '5px 6px' }} />
      </tr>
      {rows.map((r, i) => (
        <tr key={`${number}-${i}`}>
          <td style={{ padding: '5px 4px' }} />
          <td
            style={{
              textAlign: 'center',
              whiteSpace: 'nowrap',
              padding: '5px 6px',
              verticalAlign: 'middle',
            }}
          >
            {r.waktu}
          </td>
          <td
            style={{
              whiteSpace: 'pre-line',
              padding: '5px 6px',
              verticalAlign: 'middle',
              fontStyle: r.isIshoma ? 'italic' : 'normal',
            }}
          >
            {r.uraian}
          </td>
          <td style={{ whiteSpace: 'pre-line', padding: '5px 6px', verticalAlign: 'top' }}>
            {r.output}
          </td>
          <td
            style={{
              textAlign: 'center',
              whiteSpace: 'nowrap',
              padding: '5px 6px',
              verticalAlign: 'middle',
            }}
          >
            {r.keterangan}
          </td>
        </tr>
      ))}
    </>
  )
}
