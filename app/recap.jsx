'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Head, Pick, Search, Form, List, Empty, Cards } from './controls'
import Icon from './icons'
import { recap, recapCsv } from '../lib/recap.mjs'
import { months, rupiah } from '../lib/template.mjs'

export default function Recap({ data }) {
  const router = useRouter()
  const { years, year, slips, components } = data
  const [term, search] = useState(''),
    [chosen, open] = useState(null)
  const people = recap(slips)
  const items = people.filter((p) =>
    [p.name, p.job].join(' ').toLowerCase().includes(term.toLowerCase()),
  )
  const sum = (key) => people.reduce((s, p) => s + p[key], 0)
  const count = new Set(slips.map((s) => s.month)).size
  function download() {
    // Semicolons and a byte-order mark, so Excel in Indonesian opens it cleanly.
    const link = document.createElement('a')
    link.href = URL.createObjectURL(
      new Blob(['\ufeff' + recapCsv(people, components)], { type: 'text/csv' }),
    )
    link.download = `rekap-gaji-${year}.csv`
    link.click()
    URL.revokeObjectURL(link.href)
  }
  return (
    <>
      <Head title="Rekap gaji tahunan">
        {!!people.length && (
          <button className="btn btn-primary" onClick={download}>
            <Icon name="download" />
            <span>Ekspor CSV</span>
          </button>
        )}
      </Head>
      {!years.length ? (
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
              label="Tahun"
              choices={Object.fromEntries(years.map((y) => [y, String(y)]))}
              value={String(year)}
              onChange={(y) => router.push('/payroll/recap?year=' + y)}
            />
            <Search
              value={term}
              set={search}
              placeholder="Cari nama atau jabatan"
            />
          </div>
          <Cards
            items={{
              'Bulan final': count + ' dari 12',
              'Gaji kotor': rupiah(sum('gross')),
              Potongan: rupiah(sum('deductions')),
              'Total gaji bersih': rupiah(sum('net')),
            }}
          />
          <div className="history">
            <List
              key={year + term}
              items={items}
              unit="karyawan"
              headers={[
                'Karyawan',
                'Bulan dibayar',
                'Gaji kotor',
                'Potongan',
                'Gaji bersih',
              ]}
              empty={
                <Empty title="Tidak ada hasil">
                  <button
                    className="btn btn-primary"
                    onClick={() => search('')}
                  >
                    <Icon name="x" />
                    <span>Hapus filter</span>
                  </button>
                </Empty>
              }
              render={(p) => (
                <tr key={p.key} className="person-row" onClick={() => open(p)}>
                  <td>
                    <button type="button" className="row-open">
                      {p.name}
                    </button>
                    <small>{p.job}</small>
                  </td>
                  <td data-label="Bulan dibayar">
                    {Object.keys(p.months).length}
                  </td>
                  <td data-label="Gaji kotor">{rupiah(p.gross)}</td>
                  <td data-label="Potongan">{rupiah(p.deductions)}</td>
                  <td data-label="Gaji bersih">{rupiah(p.net)}</td>
                </tr>
              )}
            />
          </div>
        </>
      )}
      {chosen && (
        <Form title={chosen.name} close={() => open(null)}>
          <Cards
            items={{
              Tahun: year,
              Jabatan: chosen.job,
              'Gaji bersih': rupiah(chosen.net),
            }}
          />
          <Cards
            items={Object.fromEntries(
              components
                .filter((c) => chosen.amounts[c.id])
                .map((c) => [c.name, rupiah(chosen.amounts[c.id])]),
            )}
          />
          <div className="tablewrap">
            <table aria-label={'Gaji per bulan ' + chosen.name}>
              <thead>
                <tr>
                  <th scope="col">Bulan</th>
                  <th scope="col" className="num">
                    Gaji bersih
                  </th>
                </tr>
              </thead>
              <tbody>
                {Object.entries(chosen.months).map(([month, total]) => (
                  <tr key={month}>
                    <td>{months[month - 1]}</td>
                    <td className="num">{rupiah(total.net)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Form>
      )}
    </>
  )
}
