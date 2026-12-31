'use client'
import { useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import {
  Head,
  Pick,
  Form,
  Drawer,
  MoneyInput,
  Amounts,
  amountsOf,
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
import SlipPreview from './slip'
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
const totals = (components, amounts) => {
  const of = (type) =>
    components
      .filter((c) => c.type === type)
      .reduce((s, c) => s + (Number(amounts[c.id]) || 0), 0)
  const gross = of('EARNING'),
    deductions = of('DEDUCTION')
  return { gross, deductions, net: gross - deductions }
}

// The amounts that stay the same every month, for one person.
function FixedPay({ person, components, period, close }) {
  const fixed = components.filter((c) => !c.monthly)
  const [amounts, setAmounts] = useState(person.amounts || {})
  const total = totals(fixed, amounts)
  return (
    <Drawer title={person.name} close={close} dismiss={false}>
      <Form
        guide="salary"
        submit="Simpan"
        onSave={async (f) => {
          await post('salary', { id: person.employee, amounts: amountsOf(f) })
          return '/payroll?period=' + period.key
        }}
      >
        <Cards
          items={{
            'Pendapatan tetap': rupiah(total.gross),
            'Bersih tetap': rupiah(total.net),
          }}
        />
        <div className="employee-fields">
          {[
            ['EARNING', 'Pendapatan'],
            ['DEDUCTION', 'Potongan'],
          ].map(([type, title]) => (
            <fieldset key={type}>
              <legend>{title}</legend>
              <Amounts
                components={fixed.filter((c) => c.type === type)}
                values={person.amounts}
                onValue={(id, value) =>
                  setAmounts((old) => ({ ...old, [id]: value }))
                }
              />
            </fieldset>
          ))}
        </div>
      </Form>
    </Drawer>
  )
}

export default function Payroll({ data, canWrite, canSlips, canDirectory }) {
  const router = useRouter()
  const { periods, selected, components, settings, mailEnabled } = data
  const final = !!selected.id
  const editable = !final && canWrite
  const earnings = components.filter((c) => c.type === 'EARNING')
  const monthly = components.filter((c) => c.monthly)
  const [term, search] = useState(''),
    [filters, setFilters] = useState([]),
    [dialog, open] = useState(null),
    [review, setReview] = useState(false),
    [chosen, choose] = useState(''),
    [viewing, view] = useState(() =>
      !final && canDirectory && data.pay ? data.pay : null,
    ),
    [edits, setEdits] = useState({}),
    [saving, setSaving] = useState(''),
    [problem, setProblem] = useState('')
  // Typed amounts, what was last sent for each person, and the saves in order.
  const typed = useRef({}),
    sent = useRef({}),
    queue = useRef(Promise.resolve())

  const people = data.people.map((p) => {
    if (final || !edits[p.employee]) return p
    const amounts = { ...p.amounts, ...edits[p.employee] }
    return { ...p, amounts, ...totals(components, amounts) }
  })
  const monthValues = (person) =>
    Object.fromEntries(
      monthly.map((c) => [
        c.id,
        String(
          Number(
            typed.current[person.employee]?.[c.id] ?? person.amounts?.[c.id],
          ) || 0,
        ),
      ]),
    )
  function type(person, component, value) {
    typed.current = {
      ...typed.current,
      [person.employee]: {
        ...typed.current[person.employee],
        [component]: value,
      },
    }
    setEdits(typed.current)
  }
  // Saves one person's month when a box is left. Enter saves even unchanged.
  function save(person, asked) {
    const original = data.people.find((p) => p.employee === person.employee)
    const amounts = monthValues(person)
    const text = JSON.stringify(amounts)
    const before =
      sent.current[person.employee] ??
      JSON.stringify(
        Object.fromEntries(
          monthly.map((c) => [
            c.id,
            String(Number(original.amounts?.[c.id]) || 0),
          ]),
        ),
      )
    if (!asked && text === before) return
    sent.current[person.employee] = text
    setSaving('Menyimpan…')
    setProblem('')
    queue.current = queue.current.then(() =>
      post('adjust', {
        period: selected.key,
        id: person.employee,
        amounts,
      }).then(
        () => setSaving('Tersimpan'),
        (error) => {
          delete sent.current[person.employee]
          setSaving('')
          setProblem(person.name + ': ' + error.message)
        },
      ),
    )
  }

  const sum = (key) => people.reduce((s, p) => s + Number(p[key]), 0)
  const missing = final ? [] : people.filter(unfilled)
  const sendable = people.filter((p) => p.employee && p.delivery === 'READY')
  // Sending happens with finalizing when email is set up.
  const sendsNow = canSlips && mailEnabled
  const finalizeLabel = sendsNow ? 'Finalisasi dan kirim' : 'Finalisasi'
  const items = people.filter(
    (p) =>
      (!filters.length || (p.employee && filters.includes(p.delivery))) &&
      [p.name, p.job].join(' ').toLowerCase().includes(term.toLowerCase()),
  )
  const person = people.find((p) => String(p.employee ?? p.id) === viewing)
  // The review opens on someone whose slip has something to show.
  const sample =
    people.find((p) => String(p.id) === chosen) ||
    people.find((p) => !unfilled(p)) ||
    people[0]
  const batch = sendable.find((p) => String(p.id) === chosen) || sendable[0]
  const fixedPay = person && !final && canDirectory
  const canSendSlip =
    person &&
    final &&
    sendsNow &&
    person.employee &&
    person.delivery !== 'QUEUED'
  const lines = (p) => (
    <Cards
      items={Object.fromEntries(
        components
          .filter((c) => Number(p.amounts?.[c.id]))
          .map((c) => [c.name, rupiah(p.amounts[c.id])]),
      )}
    />
  )
  const preview = (p) =>
    canSlips && p.employee ? (
      <SlipPreview
        key={p.id}
        settings={settings}
        components={components}
        person={p}
        period={selected}
      />
    ) : (
      lines(p)
    )
  const mailOff = canSlips && !mailEnabled && (
    <p className="mail-off">Email belum aktif. Slip belum akan terkirim.</p>
  )
  const stats = (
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
  )

  return (
    <>
      {review && !final ? (
        <>
          <Head title={'Tinjau ' + periodName(selected)}>
            <button className="btn" onClick={() => setReview(false)}>
              <Icon name="back" />
              <span>Kembali</span>
            </button>
            <button className="btn btn-primary" onClick={() => open('final')}>
              <Icon name={sendsNow ? 'send' : 'lock'} />
              <span>{finalizeLabel}</span>
            </button>
          </Head>
          {stats}
          <div className="review" data-guide="final">
            <ul className="review-people" aria-label="Karyawan">
              {people.map((p) => (
                <li key={p.id}>
                  <button
                    type="button"
                    aria-current={p.id === sample.id ? 'true' : undefined}
                    onClick={() => choose(String(p.id))}
                  >
                    <span>
                      {p.name}
                      {unfilled(p) && (
                        <small className="badge b-warning">
                          Gaji belum diisi
                        </small>
                      )}
                    </span>
                    <b>{rupiah(p.net)}</b>
                  </button>
                </li>
              ))}
            </ul>
            <div>{preview(sample)}</div>
          </div>
        </>
      ) : (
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
                <span
                  className={'badge ' + (final ? 'b-success' : 'b-warning')}
                >
                  {final ? 'Final' : 'Belum final'}
                </span>
              </div>
            }
          >
            {!final && canWrite && !!people.length && (
              <button
                className="btn btn-primary"
                data-tour="finalize"
                onClick={async () => {
                  await queue.current
                  setReview(true)
                }}
              >
                <Icon name="next" />
                <span>Tinjau & finalisasi</span>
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
              {stats}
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
                <span className="save-state" role="status">
                  {saving}
                </span>
              </div>
              {problem && (
                <p className="error" role="alert">
                  {problem}
                </p>
              )}
              <div className="pay-grid">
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
                    ...earnings.map((c) => c.name),
                    'Potongan',
                    'Gaji bersih',
                    ...(final ? ['Status'] : []),
                  ]}
                  render={(p) => (
                    <tr
                      key={p.id}
                      data-employee={p.employee}
                      className={'pay-row' + (editable ? ' editable' : '')}
                    >
                      <td className="who">
                        <button
                          type="button"
                          className="row-open"
                          aria-label={
                            (!final && canDirectory
                              ? 'Ubah gaji tetap '
                              : 'Lihat slip ') + p.name
                          }
                          onClick={() => view(String(p.employee ?? p.id))}
                        >
                          {p.name}
                          {!final && canDirectory && <Icon name="pencil" />}
                        </button>
                        <small>{p.job}</small>
                        {!final && unfilled(p) && (
                          <span className="badge b-warning">
                            Gaji belum diisi
                          </span>
                        )}
                      </td>
                      {earnings.map((c) =>
                        c.monthly && editable ? (
                          <td key={c.id} className="monthly">
                            <MoneyInput
                              hideLabel
                              label={c.name}
                              name={'component-' + c.id}
                              initial={
                                edits[p.employee]?.[c.id] ?? p.amounts?.[c.id]
                              }
                              onValue={(value) => type(p, c.id, value)}
                              onCommit={(asked) => save(p, asked)}
                            />
                          </td>
                        ) : (
                          <td
                            key={c.id}
                            className={c.monthly ? 'fixed month' : 'fixed'}
                            data-label={c.name}
                          >
                            {money(p.amounts?.[c.id])}
                          </td>
                        ),
                      )}
                      <td className="fixed" data-label="Potongan">
                        {money(p.deductions)}
                      </td>
                      <td className="net">{money(p.net)}</td>
                      {final && (
                        <td className="state">
                          <span
                            className={
                              'badge ' +
                              (canSlips
                                ? (deliveryBadge[p.delivery] ?? '')
                                : 'b-success')
                            }
                          >
                            {canSlips
                              ? p.employee
                                ? delivery[p.delivery]
                                : 'Karyawan dihapus'
                              : 'Final'}
                          </span>
                        </td>
                      )}
                    </tr>
                  )}
                />
              </div>
            </>
          )}
        </>
      )}
      {dialog === 'final' && (
        <Form
          title="Finalisasi periode"
          submit={finalizeLabel}
          disabled={!!missing.length}
          close={() => open(null)}
          onSave={async () => {
            // Anything still being saved has to arrive first.
            await queue.current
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
                  <button
                    key={p.id}
                    type="button"
                    className="linked"
                    onClick={() => {
                      open(null)
                      setReview(false)
                      view(String(p.employee))
                    }}
                  >
                    {p.name}
                  </button>
                ) : (
                  <span key={p.id}>{p.name}</span>
                ),
              )}
            </div>
          ) : (
            <>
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
          close={() => open(null)}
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
          {sendable.length > 1 && (
            <Pick
              label="Pratinjau untuk"
              value={batch.id}
              choices={Object.fromEntries(sendable.map((p) => [p.id, p.name]))}
              onChange={choose}
            />
          )}
          {preview(batch)}
        </Form>
      )}
      {fixedPay && (
        <FixedPay
          key={person.employee}
          person={person}
          components={components}
          period={selected}
          close={() => {
            view(null)
            // Reloading must not bring the panel back.
            if (data.pay)
              window.history.replaceState(
                null,
                '',
                '/payroll?period=' + selected.key,
              )
          }}
        />
      )}
      {person && !fixedPay && (
        <Form
          title={person.name}
          submit={
            canSendSlip
              ? person.delivery === 'SENT'
                ? 'Kirim ulang'
                : 'Kirim'
              : null
          }
          close={() => view(null)}
          onSave={async () => {
            await post('send', { period: selected.id, id: person.id })
          }}
        >
          <Cards
            items={{
              Periode: periodName(selected),
              'Gaji bersih': rupiah(person.net),
              ...(person.number && {
                Rekening: (
                  <>
                    {person.bank} {person.number} <Copy value={person.number} />
                  </>
                ),
              }),
            }}
          />
          {preview(person)}
          {final && person.employee && mailOff}
        </Form>
      )}
    </>
  )
}
