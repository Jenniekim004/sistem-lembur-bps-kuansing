import {
  formatRekapHours,
  getMonthCalendarDays,
  MONTH_NAMES_ID,
  type CustomHolidayOverrides,
} from '@backend/services/holidays'
import type { RekapPegawaiRow } from '@backend/exporters/rekapCeklisExport'
import { BPS_INFO } from '@shared/constants'

interface RekapCeklisPrintProps {
  year: number
  monthIndex: number
  rows: RekapPegawaiRow[]
  overrides?: CustomHolidayOverrides
}

/**
 * Template cetak A4 Landscape resmi Rekap Ceklis Hari & Jam Lembur Pegawai
 * (identik dengan format Excel 01 Ceklist Hari lembur 2026 + kolom Jam Lembur Total rapi di dalam tabel).
 */
export function RekapCeklisPrint({
  year,
  monthIndex,
  rows,
  overrides,
}: RekapCeklisPrintProps) {
  const days = getMonthCalendarDays(year, monthIndex, overrides)
  const grandTotal = Math.round(rows.reduce((sum, r) => sum + r.totalHours, 0) * 100) / 100
  const monthHolidays = days.filter((d) => d.isHoliday && d.holidayName)

  return (
    <article
      className="a4-paper a4-paper-landscape"
      style={{
        fontFamily: 'Calibri, "Segoe UI", Arial, Helvetica, sans-serif',
        fontSize: '8.5pt',
        lineHeight: 1.25,
      }}
    >
      <div style={{ textAlign: 'center', marginBottom: '6px' }}>
        <h2 style={{ margin: 0, fontSize: '13pt', fontWeight: 700, color: '#000000' }}>
          Rekap Hari Lembur {year}
        </h2>
        <div style={{ fontSize: '9pt', color: '#333333', marginTop: '2px' }}>
          {BPS_INFO.satkerFull}
        </div>
      </div>

      <div style={{ fontWeight: 700, fontSize: '10pt', marginBottom: '6px', color: '#000000' }}>
        Bulan {MONTH_NAMES_ID[monthIndex]} {year}
      </div>

      <table
        style={{
          width: '100%',
          borderCollapse: 'collapse',
          tableLayout: 'fixed',
          border: '1.5px solid #000000',
        }}
      >
        <thead>
          <tr>
            <th
              rowSpan={3}
              style={{
                width: '26px',
                backgroundColor: '#FBE5D6',
                border: '1px solid #000000',
                textAlign: 'center',
                fontWeight: 700,
                padding: '3px 2px',
              }}
            >
              No
            </th>
            <th
              rowSpan={3}
              style={{
                width: '162px',
                backgroundColor: '#FBE5D6',
                border: '1px solid #000000',
                textAlign: 'center',
                fontWeight: 700,
                padding: '3px 6px',
              }}
            >
              Nama
            </th>
            <th
              colSpan={days.length}
              style={{
                backgroundColor: '#FBE5D6',
                border: '1px solid #000000',
                textAlign: 'center',
                fontWeight: 700,
                padding: '3px 2px',
              }}
            >
              Tanggal
            </th>
            <th
              rowSpan={3}
              style={{
                width: '54px',
                backgroundColor: '#F4D6C1',
                border: '1px solid #000000',
                borderLeft: '1.5px solid #000000',
                textAlign: 'center',
                fontWeight: 700,
                padding: '3px 3px',
                lineHeight: 1.2,
              }}
            >
              Jam
              <br />
              Lembur
              <br />
              Total
            </th>
          </tr>
          <tr>
            {days.map((d) => (
              <th
                key={`n-${d.iso}`}
                style={{
                  backgroundColor: '#FBE5D6',
                  border: '1px solid #000000',
                  textAlign: 'center',
                  fontWeight: 700,
                  padding: '2px 0',
                  fontSize: '8pt',
                  color: d.isRed ? '#DC2626' : '#000000',
                }}
              >
                {d.day}
              </th>
            ))}
          </tr>
          <tr>
            {days.map((d) => (
              <th
                key={`d-${d.iso}`}
                style={{
                  backgroundColor: '#FBE5D6',
                  border: '1px solid #000000',
                  height: '52px',
                  padding: '2px 0',
                  verticalAlign: 'middle',
                  textAlign: 'center',
                }}
              >
                <div
                  style={{
                    writingMode: 'vertical-rl',
                    transform: 'rotate(180deg)',
                    margin: '0 auto',
                    fontSize: '7.5pt',
                    fontWeight: d.isRed ? 700 : 500,
                    color: d.isRed ? '#DC2626' : '#000000',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {d.dayName}
                </div>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 ? (
            <tr>
              <td
                colSpan={days.length + 3}
                style={{
                  border: '1px solid #000000',
                  textAlign: 'center',
                  padding: '14px',
                  fontStyle: 'italic',
                  color: '#555555',
                }}
              >
                Belum ada catatan jam lembur pada bulan {MONTH_NAMES_ID[monthIndex]} {year}.
              </td>
            </tr>
          ) : (
            rows.map((row, idx) => (
              <tr key={row.pegawaiId}>
                <td
                  style={{
                    border: '1px solid #000000',
                    textAlign: 'center',
                    padding: '3px 2px',
                  }}
                >
                  {idx + 1}
                </td>
                <td
                  style={{
                    border: '1px solid #000000',
                    padding: '3px 5px',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {row.nama}
                </td>
                {days.map((d) => {
                  const hrs = row.hoursByIso[d.iso] ?? 0
                  return (
                    <td
                      key={`${row.pegawaiId}-${d.iso}`}
                      style={{
                        border: '1px solid #000000',
                        textAlign: 'center',
                        padding: '3px 0',
                        fontWeight: hrs > 0 ? 700 : 400,
                        backgroundColor: hrs > 0 ? '#84C441' : '#FFFFFF',
                        color: '#000000',
                      }}
                    >
                      {formatRekapHours(hrs)}
                    </td>
                  )
                })}
                <td
                  style={{
                    border: '1px solid #000000',
                    borderLeft: '1.5px solid #000000',
                    textAlign: 'center',
                    fontWeight: 700,
                    backgroundColor: '#F3F7FD',
                    padding: '3px 2px',
                  }}
                >
                  {formatRekapHours(row.totalHours) || '0'}
                </td>
              </tr>
            ))
          )}
          <tr>
            <td
              colSpan={days.length + 2}
              style={{
                border: '1px solid #000000',
                borderTop: '1.5px solid #000000',
                textAlign: 'right',
                fontWeight: 700,
                padding: '4px 8px',
                backgroundColor: '#E7EFFA',
              }}
            >
              Total Jam Lembur Bulan {MONTH_NAMES_ID[monthIndex]} {year}
            </td>
            <td
              style={{
                border: '1px solid #000000',
                borderTop: '1.5px solid #000000',
                borderLeft: '1.5px solid #000000',
                textAlign: 'center',
                fontWeight: 700,
                fontSize: '9.5pt',
                backgroundColor: '#E7EFFA',
                padding: '4px 2px',
              }}
            >
              {formatRekapHours(grandTotal) || '0'}
            </td>
          </tr>
        </tbody>
      </table>

      {monthHolidays.length > 0 && (
        <p style={{ marginTop: '8px', fontSize: '7.8pt', color: '#DC2626', fontStyle: 'italic' }}>
          Keterangan Tanggal Merah (Hari Libur / Cuti Bersama):{' '}
          {monthHolidays
            .map((h) => `${h.day} ${MONTH_NAMES_ID[monthIndex]} (${h.holidayName})`)
            .join(' • ')}
        </p>
      )}
    </article>
  )
}
