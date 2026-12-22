'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Head, Pick, List, Empty, Cards } from './controls'
import Icon from './icons'
import { periodName, rupiah } from '../lib/template.mjs'

const durations = {
  3: '3 bulan terakhir',
  6: '6 bulan terakhir',
  12: '12 bulan terakhir',
  all: 'Semua periode',
}
const columns = {
  Periode: (r) => periodName(r),
  Karyawan: (r) => r.people,
  'Gaji kotor': (r) => r.gross,
  Potongan: (r) => r.deductions,
  'Gaji bersih': (r) => r.net,
  'Slip terkirim': (r) => r.sent,
}

export default function History({ data }) {
  const router = useRouter()
  const [duration, setDuration] = useState('12')
  const rows = data.history.filter(
    (r) => duration === 'all' || r.i > data.current - Number(duration),
  )
  const sum = (key) => rows.reduce((s, r) => s + Number(r[key]), 0)
  function download() {
    // Semicolons and a byte-order mark, so Excel in Indonesian opens it cleanly.
    const lines = [
      Object.keys(columns),
      ...rows.map((r) => Object.values(columns).map((get) => get(r))),
    ].map((line) => line.join(';'))
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv' }),
    )
    link.download = `riwayat-gaji-${rows.at(-1).key}-sampai-${rows[0].key}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }
  return (
    <>
      <Head title="Riwayat gaji">
        {!!rows.length && (
          <button className="btn btn-primary" onClick={download}>
            <Icon name="download" />
            <span>Ekspor CSV</span>
          </button>
        )}
      </Head>
      {!data.history.length ? (
        <Empty title="Belum ada periode final">
          <Link className="btn btn-primary" href="/payroll">
            <Icon name="next" />
            <span>Buka slip gaji</span>
          </Link>
        </Empty>
      ) : (
        <>
          <div className="toolbar">
            <Pick
              compact
              label="Rentang waktu"
              choices={durations}
              value={duration}
              onChange={setDuration}
            />
          </div>
          {!!rows.length && (
            <Cards
              items={{
                Periode: rows.length,
                'Gaji kotor': rupiah(sum('gross')),
                Potongan: rupiah(sum('deductions')),
                'Total gaji bersih': rupiah(sum('net')),
              }}
            />
          )}
          <div className="history">
            <List
              key={duration}
              items={rows}
              unit="periode"
              headers={Object.keys(columns)}
              empty={
                <Empty title="Tidak ada periode pada rentang ini">
                  <button
                    className="btn btn-primary"
                    onClick={() => setDuration('all')}
                  >
                    <Icon name="refresh" />
                    <span>Tampilkan semua</span>
                  </button>
                </Empty>
              }
              render={(r) => (
                <tr
                  key={r.i}
                  className="person-row"
                  onClick={(e) => {
                    if (!e.target.closest('a'))
                      router.push('/payroll?period=' + r.key)
                  }}
                >
                  {Object.entries(columns).map(([name, get], index) => (
                    <td key={name} data-label={name}>
                      {index === 0 ? (
                        <Link
                          className="account-name"
                          href={'/payroll?period=' + r.key}
                        >
                          {get(r)}
                        </Link>
                      ) : index >= 2 && index <= 4 ? (
                        rupiah(get(r))
                      ) : (
                        get(r)
                      )}
                    </td>
                  ))}
                </tr>
              )}
            />
          </div>
        </>
      )}
    </>
  )
}
