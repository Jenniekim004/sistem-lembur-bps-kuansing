import { BPS_INFO } from '@shared/constants'
import {
  formatBulanTahunSpkl,
  formatPermintaanDatesWord,
  formatTanggalIndonesia,
  getDefaultSpklNomor,
  getTahunFromIso,
  getTodayIsoDate,
} from '@backend/services/overtime'
import type { KepalaBpsInfo, PermintaanLembur } from '@shared/types'
import { FooterBps, KopSuratBps } from './KopSuratBps'

interface SpklPrintProps {
  permintaan: PermintaanLembur
  includeLampiran?: boolean
  kepalaBps?: KepalaBpsInfo
}

export function SpklPrint({ permintaan, includeLampiran = false, kepalaBps }: SpklPrintProps) {
  const kepala = kepalaBps ?? BPS_INFO.kepalaBps
  const tanggalSpkl = permintaan.tanggal_spkl || getTodayIsoDate()
  const nomorSpkl = permintaan.nomor_spkl?.trim() || getDefaultSpklNomor(tanggalSpkl)
  const bulanTahun = formatBulanTahunSpkl(tanggalSpkl)
  const tahun = getTahunFromIso(tanggalSpkl)

  return (
    <div>
      {/* HALAMAN 1: FORMAT RESMI SPKL PERSIS PDF BPS KABUPATEN KUANTAN SINGINGI */}
      <article
        className="a4-paper flex flex-col justify-between"
        style={{ minHeight: '272mm' }}
      >
        <div>
          <KopSuratBps />

          {/* Judul Tengah */}
          <div className="mb-8 mt-6 text-center">
            <h2
              style={{
                fontSize: '11.5pt',
                fontWeight: 700,
                margin: 0,
                letterSpacing: '0.02em',
              }}
            >
              SURAT PERINTAH KERJA LEMBUR
            </h2>
            <div style={{ fontSize: '10.5pt', marginTop: '4px' }}>
              NOMOR: {nomorSpkl}
            </div>
          </div>

          {/* 3 Paragraf Resmi SE 34/PB/2013 */}
          <div
            style={{
              fontSize: '10.8pt',
              lineHeight: 1.75,
              textAlign: 'justify',
            }}
          >
            <p style={{ margin: '0 0 14px 0', textIndent: '38px' }}>
              Menunjuk Surat Edaran Direktur Jenderal Perbendaharaan Nomor SE 34/PB/2013 tentang
              Tata Cara Administrasi Kehadiran dan Pelaporan Pelaksanaan Kerja Lembur, kami
              menugaskan pegawai yang namanya tercantum dalam Surat Pernyataan Tanggung Jawab
              Perintah Lembur (SPTPL) sebagaimana tercantum dalam Lampiran Surat Perintah ini
              untuk melaksanakan kerja lembur di Bulan {bulanTahun} pada hari/tanggal sebagaimana
              tersebut dalam SPTPL.
            </p>

            <p style={{ margin: '0 0 14px 0', textIndent: '38px' }}>
              Segala biaya yang timbul berkenaan dengan pelaksanaan kerja lembur tersebut
              dibebankan pada DIPA Kantor {BPS_INFO.satkerFull} Tahun {tahun}.
            </p>

            <p style={{ margin: '0 0 14px 0', textIndent: '38px' }}>
              Demikian untuk dapat dilaksanakan dengan penuh tanggung jawab dengan tetap menjaga
              integritas dan kode etik pegawai.
            </p>
          </div>

          {/* Blok Tanda Tangan Kanan Bawah — Center aligned sesuai PDF resmi */}
          <div className="avoid-break mt-14 flex justify-end">
            <div
              style={{
                width: '275px',
                textAlign: 'center',
                fontSize: '10.5pt',
                lineHeight: 1.5,
              }}
            >
              <div>
                {BPS_INFO.kota}, {formatTanggalIndonesia(tanggalSpkl)}
              </div>
              <div>{BPS_INFO.kepalaBps.jabatanKpa}</div>
              <div>{BPS_INFO.satkerShort}</div>
              <div style={{ height: '72px' }} />
              <div>{kepala.nama}</div>
              <div>NIP {kepala.nip}</div>
            </div>
          </div>
        </div>

        <FooterBps />
      </article>

      {/* HALAMAN 2 (OPSIONAL): LAMPIRAN DAFTAR PEGAWAI DARI PERMINTAAN LEMBUR */}
      {includeLampiran && permintaan.pegawai_list.length > 0 && (
        <article
          className="a4-paper page-break-before mt-6 flex flex-col justify-between print:mt-0"
          style={{ minHeight: '272mm' }}
        >
          <div>
            <KopSuratBps />

            <div className="mb-4 text-center">
              <h3 style={{ fontSize: '11pt', fontWeight: 700, margin: 0 }}>
                LAMPIRAN SURAT PERINTAH KERJA LEMBUR (SPKL)
              </h3>
              <div style={{ fontSize: '10pt', marginTop: '3px' }}>
                NOMOR: {nomorSpkl}
              </div>
            </div>

            <div style={{ fontSize: '10pt', marginBottom: '12px', lineHeight: 1.55 }}>
              <div>
                <strong>Unit Pengaju:</strong> {permintaan.dari}
              </div>
              <div>
                <strong>Hari / Tanggal Lembur:</strong>{' '}
                {formatPermintaanDatesWord(
                  permintaan.tanggal_list,
                  permintaan.tanggal_mulai,
                  permintaan.tanggal_selesai
                )}
              </div>
              <div>
                <strong>Kegiatan:</strong> {permintaan.kegiatan}
              </div>
              <div>
                <strong>Kode Akun:</strong>{' '}
                <span style={{ fontFamily: 'Consolas, Menlo, monospace' }}>
                  {permintaan.kode_akun || BPS_INFO.defaultKodeAkun}
                </span>
              </div>
            </div>

            <table className="bps-table">
              <thead>
                <tr>
                  <th style={{ width: '7%' }}>NO.</th>
                  <th style={{ width: '32%' }}>NAMA / NIP</th>
                  <th style={{ width: '10%' }}>GOL.</th>
                  <th style={{ width: '35%' }}>JABATAN</th>
                  <th style={{ width: '16%' }}>STATUS</th>
                </tr>
              </thead>
              <tbody>
                {permintaan.pegawai_list.map((p, idx) => (
                  <tr key={p.id}>
                    <td style={{ textAlign: 'center' }}>{idx + 1}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.nama}</div>
                      <div style={{ fontSize: '8.5pt' }}>{p.nip}</div>
                    </td>
                    <td style={{ textAlign: 'center' }}>{p.golongan}</td>
                    <td>{p.jabatan}</td>
                    <td style={{ textAlign: 'center' }}>{p.status_kepegawaian}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <div className="avoid-break mt-10 flex justify-end">
              <div
                style={{
                  width: '275px',
                  textAlign: 'center',
                  fontSize: '10.5pt',
                  lineHeight: 1.5,
                }}
              >
                <div>
                  {BPS_INFO.kota}, {formatTanggalIndonesia(tanggalSpkl)}
                </div>
                <div>{BPS_INFO.kepalaBps.jabatanKpa}</div>
                <div>{BPS_INFO.satkerShort}</div>
                <div style={{ height: '68px' }} />
                <div>{kepala.nama}</div>
                <div>NIP {kepala.nip}</div>
              </div>
            </div>
          </div>

          <FooterBps />
        </article>
      )}
    </div>
  )
}
