import { BPS_INFO } from '@shared/constants'
import {
  formatGolonganSptpl,
  formatHariSlashTanggal,
  formatHoursSptplNumber,
  formatTanggalIndonesia,
} from '@backend/services/overtime'
import type { KepalaBpsInfo, SptplPegawaiEntry, StatusKepegawaian } from '@shared/types'
import { FooterBps, KopSuratBps } from './KopSuratBps'

interface SptplPrintProps {
  nomorSurat: string
  tanggalSurat: string
  tanggalLembur: string
  kategori: StatusKepegawaian
  daftarPegawai: SptplPegawaiEntry[]
  kepalaBps?: KepalaBpsInfo
}

export function SptplPrint({
  nomorSurat,
  tanggalSurat,
  tanggalLembur,
  kategori,
  daftarPegawai,
  kepalaBps,
}: SptplPrintProps) {
  const kepala = kepalaBps ?? BPS_INFO.kepalaBps
  const defaultPlaceholder =
    kategori === 'PPPK'
      ? BPS_INFO.sptplNomorPlaceholderPppk
      : BPS_INFO.sptplNomorPlaceholderPns

  const isPns = kategori === 'PNS'

  return (
    <article
      className="a4-paper flex flex-col justify-between"
      style={{
        minHeight: '272mm',
        fontFamily: 'Arial, Helvetica, sans-serif',
        fontSize: '10pt',
      }}
    >
      <div>
        <KopSuratBps />

        {/* Judul Resmi SPTPL — persis XML SPTPL__September_2026.docx & PPPK */}
        <div style={{ textAlign: 'center', marginTop: '8px', marginBottom: '12px', lineHeight: 1.5 }}>
          <h2
            style={{
              fontSize: '10pt',
              fontWeight: 700,
              margin: 0,
            }}
          >
            SURAT PERNYATAAN TANGGUNG JAWAB PERINTAH LEMBUR (SPTPL)
          </h2>
          <div style={{ fontSize: '10pt', fontWeight: 400, marginTop: '2px' }}>
            NOMOR : {nomorSurat?.trim() || defaultPlaceholder}
          </div>
        </div>

        {/* Teks Pembuka Persis Word XML */}
        <div style={{ fontSize: '10pt', lineHeight: 1.55, marginBottom: '8px', textAlign: 'justify' }}>
          <p style={{ margin: '0 0 12px 0' }}>
            Yang bertanda tangan dibawah ini, {BPS_INFO.kepalaBps.jabatan} bertanggung jawab atas
            pelaksanaan kerja lembur di lingkungan {BPS_INFO.satkerFull} yang dilaksanakan pada:
          </p>
          <p style={{ margin: '0 0 6px 0', fontWeight: 700 }}>
            HARI/Tanggal : {formatHariSlashTanggal(tanggalLembur)}
          </p>
          <p style={{ margin: 0 }}>
            Oleh pegawai dengan rincian nama, waktu lembur dan uraian pekerjaan lembur sebagai
            berikut :
          </p>
        </div>

        {/* Tabel 6 Kolom Putih Polos Persis Screenshot Word SPTPL (PNS & PPPK) */}
        <table className="bps-table" style={{ tableLayout: 'fixed' }}>
          <thead>
            <tr>
              <th style={{ width: '6%' }}>NO.</th>
              <th style={{ width: isPns ? '29%' : '26%' }}>NAMA/NIP</th>
              <th style={{ width: isPns ? '7.5%' : '8.5%' }}>{isPns ? 'GOL.' : 'GOL'}</th>
              <th style={{ width: isPns ? '15.5%' : '17.5%' }}>JABATAN</th>
              <th style={{ width: '11.5%' }}>JUMLAH JAM KERJA LEMBUR</th>
              <th style={{ width: '30.5%' }}>URAIAN PEKERJAAN LEMBUR</th>
            </tr>
          </thead>
          <tbody>
            {daftarPegawai.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ textAlign: 'center', padding: '18px' }}>
                  Tidak ada data laporan lembur kategori {kategori} pada tanggal ini.
                </td>
              </tr>
            ) : (
              daftarPegawai.map((row, idx) => (
                <tr key={`${row.pegawai_id}-${row.laporan_id}`}>
                  <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>{idx + 1}</td>
                  <td style={{ textAlign: 'left', verticalAlign: 'middle' }}>
                    <div>{row.nama}</div>
                    <div style={{ marginTop: '2px' }}>{row.nip}</div>
                  </td>
                  <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>
                    {formatGolonganSptpl(row.golongan, kategori)}
                  </td>
                  <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>{row.jabatan}</td>
                  <td style={{ textAlign: 'center', verticalAlign: 'middle' }}>
                    {formatHoursSptplNumber(row.jumlah_jam)}
                  </td>
                  <td
                    style={{
                      textAlign: 'left',
                      verticalAlign: 'middle',
                      whiteSpace: 'pre-line',
                    }}
                  >
                    {row.uraian_pekerjaan || '—'}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>

        {/* Tanda Tangan Kanan Bawah — Center aligned sejajar kanan persis screenshot Word */}
        <div className="avoid-break mt-6 flex justify-end" style={{ fontSize: '10pt' }}>
          <div style={{ width: '275px', textAlign: 'center', lineHeight: 1.48 }}>
            <div>
              {BPS_INFO.kota}, {formatTanggalIndonesia(tanggalSurat)}
            </div>
            <div>{BPS_INFO.kepalaBps.jabatanKpa}</div>
            <div>{BPS_INFO.satkerFull}</div>
            <div style={{ height: '74px' }} />
            <div>{kepala.namaSptpl}</div>
          </div>
        </div>
      </div>

      <FooterBps />
    </article>
  )
}
