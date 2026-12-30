'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Head,
  Pick,
  Form,
  Input,
  List,
  Search,
  FilterMenu,
  Empty,
  Copy,
  Cards,
  money,
  post,
} from './controls'
import Icon from './icons'
import MailPreview from './mail-preview'
import { periodName, rupiah } from '../lib/template.mjs'

const delivery = {
  READY: 'Siap dikirim',
  QUEUED: 'Antrean',
  FAILED: 'Gagal',
  SENT: 'Terkirim',
}
const deliveryDots = {
  READY: '#2f7ed8',
  QUEUED: '#d99a00',
  FAILED: '#d93a2b',
  SENT: '#1f9d47',
}
const deliveryBadge = {
  READY: 'b-info',
  QUEUED: 'b-warning',
  SENT: 'b-success',
}
const unfilled = (p) => Number(p.gross) <= 0 || Number(p.net) < 0

// An open month: type this month's amounts and see the slip change with them.
function Adjust({ slip, period, components, preview, close, canDirectory }) {
  const monthly = components.filter((c) => c.monthly)
  const [values, set] = useState(() =>
    Object.fromEntries(monthly.map((c) => [c.id, slip.amounts?.[c.id] || 0])),
  )
  const amounts = { ...slip.amounts, ...values }
  const total = (type) =>
    components
      .filter((c) => c.type === type)
      .reduce((s, c) => s + (Number(amounts[c.id]) || 0), 0)
  const gross = total('EARNING'),
    deductions = total('DEDUCTION')
  return (
    <Form
      title={slip.name}
      guide="adjust"
      submit="Simpan"
      close={close}
      onSave={async () => {
        await post('adjust', {
          period: period.key,
          id: slip.employee,
          amounts: values,
        })
      }}
    >
      <Cards
        items={{
          Periode: periodName(period),
          Jabatan: slip.job,
          'Gaji bersih': rupiah(gross - deductions),
        }}
      />
      <div className="grid2">
        {monthly.map((c) => (
          <Input
            key={c.id}
            name={'component-' + c.id}
            label={c.name}
            type="number"
            min="0"
            max="9999999999999"
            initial={values[c.id]}
            onFocus={(e) => e.target.select()}
            onChange={(e) => set({ ...values, [c.id]: e.target.value })}
          />
        ))}
      </div>
      {preview({
        ...slip,
        amounts,
        gross,
        deductions,
        net: gross - deductions,
      })}
      {canDirectory && (
        <Link className="btn" href={`/employees/${slip.employee}?tab=gaji`}>
          <Icon name="pencil" />
          <span>Ubah gaji tetap</span>
        </Link>
      )}
    </Form>
  )
}

export default function Payroll({ data, canWrite, canSlips, canDirectory }) {
  const router = useRouter()
  const { periods, selected, people, components, settings, mailEnabled } = data
  const [term, search] = useState(''),
    [filters, setFilters] = useState([]),
    [dialog, open] = useState(null),
    [chosen, choose] = useState('')
  const final = !!selected.id
  const monthly = components.filter((c) => c.monthly)
  const editable = !final && canWrite
  const close = () => open(null)
  const sum = (key) => people.reduce((s, p) => s + Number(p[key]), 0)
  const missing = final ? [] : people.filter(unfilled)
  const sendable = people.filter((p) => p.employee && p.delivery === 'READY')
  const status = (p) =>
    final
      ? canSlips
        ? p.employee
          ? [delivery[p.delivery], deliveryBadge[p.delivery]]
          : ['Karyawan dihapus', '']
        : ['Final', 'b-success']
      : unfilled(p)
        ? ['Gaji belum diisi', 'b-warning']
        : ['Lengkap', 'b-success']
  const items = people.filter(
    (p) =>
      (!filters.length || (p.employee && filters.includes(p.delivery))) &&
      [p.name, p.job].join(' ').toLowerCase().includes(term.toLowerCase()),
  )
  // Sending happens with finalizing when email is set up.
  const sendsNow = canSlips && mailEnabled
  // The person shown in the preview of an action that covers everyone.
  const group = dialog === 'send' ? sendable : people
  const sample = group.find((p) => String(p.id) === chosen) || group[0]
  const slip = typeof dialog === 'object' ? dialog : null
  const canSendSlip =
    slip && final && sendsNow && slip.employee && slip.delivery !== 'QUEUED'
  const preview = (person) =>
    canSlips && (
      <MailPreview
        settings={settings}
        components={components}
        person={person}
        period={selected}
      />
    )
  const pickPerson = canSlips && group.length > 1 && (
    <Pick
      label="Pratinjau untuk"
      value={sample.id}
      choices={Object.fromEntries(group.map((p) => [p.id, p.name]))}
      onChange={choose}
    />
  )
  const mailOff = canSlips && !mailEnabled && (
    <p className="mail-off">Email belum aktif. Slip belum akan terkirim.</p>
  )
  return (
    <>
      <Head
        title="Slip gaji"
        context={
          <div className="period-context">
            <Pick
              compact
              label="Periode"
              choices={Object.fromEntries(
                periods.map((p) => [p.key, periodName(p)]),
              )}
              value={selected.key}
              onChange={(key) => router.push('/payroll?period=' + key)}
            />
            <span className={'badge ' + (final ? 'b-success' : 'b-warning')}>
              {final ? 'Final' : 'Belum final'}
            </span>
          </div>
        }
      >
        {!final && canWrite && !!people.length && (
          <button
            className="btn btn-primary"
            data-tour="finalize"
            onClick={() => open('final')}
          >
            <Icon name={sendsNow ? 'send' : 'lock'} />
            <span>{sendsNow ? 'Finalisasi dan kirim' : 'Finalisasi'}</span>
          </button>
        )}
        {final && sendsNow && !!sendable.length && (
          <button
            className="btn btn-primary"
            data-tour="send-all"
            onClick={() => open('send')}
          >
            <Icon name="send" />
            <span>Kirim {sendable.length} slip</span>
          </button>
        )}
      </Head>
      {!people.length ? (
        <Empty title="Belum ada karyawan aktif">
          {canDirectory ? (
            <Link className="btn btn-primary" href="/employees">
              <Icon name="plus" />
              <span>Tambah karyawan</span>
            </Link>
          ) : (
            <button
              className="btn btn-primary"
              onClick={() => router.refresh()}
            >
              <Icon name="refresh" />
              <span>Muat ulang</span>
            </button>
          )}
        </Empty>
      ) : (
        <>
          <div className="stats payroll">
            {Object.entries({
              Karyawan: people.length,
              'Gaji kotor': rupiah(sum('gross')),
              Potongan: rupiah(sum('deductions')),
              'Total gaji bersih': rupiah(sum('net')),
            }).map(([name, value]) => (
              <div className="stat" key={name}>
                <span>{name}</span>
                <b>{value}</b>
              </div>
            ))}
          </div>
          <div className="toolbar">
            <Search
              value={term}
              set={search}
              placeholder="Cari nama atau jabatan"
            />
            {final && canSlips && (
              <FilterMenu
                label="Status kirim"
                value={filters}
                onChange={setFilters}
                choices={delivery}
                dots={deliveryDots}
              />
            )}
          </div>
          <List
            key={[term, filters].join('|')}
            items={items}
            unit="karyawan"
            empty={
              <Empty title="Tidak ada hasil">
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    search('')
                    setFilters([])
                  }}
                >
                  <Icon name="x" />
                  <span>Hapus filter</span>
                </button>
              </Empty>
            }
            headers={[
              'Karyawan',
              ...monthly.map((c) => c.name),
              'Gaji kotor',
              'Potongan',
              'Gaji bersih',
              'Status',
            ]}
            render={(p) => {
              const [text, tone] = status(p)
              return (
                <tr
                  key={p.id}
                  className={'record' + (editable ? ' editable' : '')}
                  onClick={() => open(p)}
                >
                  <td>
                    <button type="button" className="row-open">
                      {p.name}
                    </button>
                    <small>{p.job}</small>
                  </td>
                  {monthly.map((c) => (
                    <td key={c.id} className="extra">
                      {money(p.amounts?.[c.id])}
                    </td>
                  ))}
                  <td className="extra">{money(p.gross)}</td>
                  <td className="extra">{money(p.deductions)}</td>
                  <td className="net">{money(p.net)}</td>
                  <td className="state">
                    <span className={'badge ' + tone}>{text}</span>
                  </td>
                </tr>
              )
            }}
          />
        </>
      )}
      {dialog === 'final' && (
        <Form
          title="Finalisasi periode"
          guide="final"
          submit={sendsNow ? 'Finalisasi dan kirim' : 'Finalisasi'}
          disabled={!!missing.length}
          close={close}
          onSave={async () => {
            await post('finalize', {
              period: selected.key,
              count: people.length,
              net: sum('net'),
              send: sendsNow,
            })
            return '/payroll?period=' + selected.key
          }}
        >
          <Cards
            items={{
              Periode: periodName(selected),
              Karyawan: people.length,
              'Total gaji bersih': rupiah(sum('net')),
            }}
          />
          {missing.length ? (
            <div className="warning">
              <b>Gaji belum diisi</b>
              {missing.map((p) =>
                canDirectory ? (
                  <Link key={p.id} href={`/employees/${p.employee}?tab=gaji`}>
                    {p.name}
                  </Link>
                ) : (
                  <span key={p.id}>{p.name}</span>
                ),
              )}
            </div>
          ) : (
            <>
              {pickPerson}
              {preview(sample)}
              <p>Gaji tidak dapat diubah setelah finalisasi.</p>
              {mailOff}
            </>
          )}
        </Form>
      )}
      {dialog === 'send' && (
        <Form
          title="Kirim slip gaji"
          submit={`Kirim ${sendable.length} slip`}
          close={close}
          onSave={async () => {
            await post('send', { period: selected.id })
          }}
        >
          <Cards
            items={{
              Periode: periodName(selected),
              Penerima: sendable.length,
              'Total gaji bersih': rupiah(
                sendable.reduce((s, p) => s + Number(p.net), 0),
              ),
            }}
          />
          {pickPerson}
          {preview(sample)}
        </Form>
      )}
      {slip && editable && (
        <Adjust
          slip={slip}
          period={selected}
          components={components}
          preview={preview}
          close={close}
          canDirectory={canDirectory}
        />
      )}
      {slip && !editable && (
        <Form
          title={slip.name}
          submit={
            canSendSlip
              ? slip.delivery === 'SENT'
                ? 'Kirim ulang'
                : 'Kirim'
              : null
          }
          close={close}
          onSave={async () => {
            await post('send', { period: selected.id, id: slip.id })
          }}
        >
          <Cards
            items={{
              Periode: periodName(selected),
              Jabatan: slip.job,
              'Gaji bersih': rupiah(slip.net),
              ...(slip.number && {
                Rekening: (
                  <>
                    {slip.bank} {slip.number} <Copy value={slip.number} />
                  </>
                ),
              }),
            }}
          />
          {canSlips && slip.employee ? (
            preview(slip)
          ) : (
            <Cards
              items={Object.fromEntries(
                components
                  .filter((c) => Number(slip.amounts?.[c.id]))
                  .map((c) => [c.name, rupiah(slip.amounts[c.id])]),
              )}
            />
          )}
          {!final && canDirectory && (
            <Link className="btn" href={`/employees/${slip.employee}?tab=gaji`}>
              <Icon name="pencil" />
              <span>Ubah gaji</span>
            </Link>
          )}
          {final && slip.employee && mailOff}
        </Form>
      )}
    </>
  )
}
