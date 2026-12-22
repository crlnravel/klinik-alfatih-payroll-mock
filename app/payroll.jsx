'use client'
import { Fragment, useState } from 'react'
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
  Amounts,
  amountsOf,
  monthNames,
  money,
  post,
} from './controls'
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
export default function Payroll({
  sending,
  data,
  editable,
  canSend,
  canDirectory,
}) {
  const router = useRouter()
  const { periods, selected, people, components } = data
  const [term, search] = useState(''),
    [filters, setFilters] = useState([]),
    [expanded, expand] = useState(''),
    [action, setAction] = useState('')
  const [month, setMonth] = useState(
    String(selected ? (selected.month % 12) + 1 : new Date().getMonth() + 1),
  )
  const [year, setYear] = useState(
    String(
      selected
        ? selected.year + Number(selected.month === 12)
        : new Date().getFullYear(),
    ),
  )
  const draft = selected?.status === 'DRAFT'
  const title = sending ? 'Kirim slip gaji' : 'Penggajian'
  const label = (p) => monthNames[p.month - 1] + ' ' + p.year
  const choices = Object.fromEntries(periods.map((p) => [p.id, label(p)]))
  if (!sending && editable && draft) choices.new = '+ Buat periode baru'
  const items = people.filter(
    (p) =>
      (!filters.length || filters.includes(p.delivery)) &&
      [p.name, p.job].join(' ').toLowerCase().includes(term.toLowerCase()),
  )
  const total = (key) =>
    'Rp ' + money(people.reduce((s, p) => s + Number(p[key]), 0))
  const count = (key) => people.filter((p) => p.delivery === key).length
  const stats = sending
    ? {
        'Total slip': people.length,
        Terkirim: count('SENT'),
        'Siap dikirim': count('READY'),
        Gagal: count('FAILED'),
      }
    : {
        Karyawan: people.length,
        'Gaji kotor': total('gross'),
        Potongan: total('deductions'),
        'Total gaji bersih': total('net'),
      }
  const close = () => setAction('')
  const context = selected && (
    <div className="period-context">
      <Pick
        compact
        label="Periode"
        choices={choices}
        value={selected.id}
        onChange={(v) =>
          v === 'new'
            ? setAction('new')
            : router.push(location.pathname + '?period=' + v)
        }
      />
      <span className={'badge ' + (draft ? 'b-warning' : 'b-success')}>
        {draft ? 'Draf' : 'Final'}
      </span>
    </div>
  )
  return (
    <>
      <Head title={title} context={context}>
        {editable && !sending && selected && !draft && (
          <button
            className="btn btn-primary"
            data-tour="new-period"
            onClick={() => setAction('new')}
          >
            Buat periode baru
          </button>
        )}
        {editable && !sending && draft && (
          <button
            className="btn btn-primary"
            data-tour="finalize"
            onClick={() => setAction('final')}
          >
            Finalisasi periode
          </button>
        )}
        {sending && selected && !draft && (
          <button
            className="btn btn-primary"
            data-tour="send-all"
            disabled={!count('READY')}
            onClick={() => setAction('all')}
          >
            Kirim {count('READY')} slip
          </button>
        )}
      </Head>
      {sending && draft ? (
        <Empty title="Slip tersedia setelah periode difinalisasi">
          <Link
            className="btn btn-primary"
            href={'/payroll?period=' + selected.id}
          >
            Buka daftar gaji
          </Link>
        </Empty>
      ) : !selected ? (
        sending ? (
          <Empty title="Belum ada slip gaji">
            <Link className="btn btn-primary" href="/payroll">
              Buka daftar gaji
            </Link>
          </Empty>
        ) : (
          <Empty title="Belum ada periode gaji">
            {data.staff === 0 && canDirectory ? (
              <Link className="btn btn-primary" href="/employees">
                Tambah karyawan
              </Link>
            ) : editable ? (
              <button
                className="btn btn-primary"
                data-tour="new-period"
                onClick={() => setAction('new')}
              >
                Buat periode baru
              </button>
            ) : (
              <button
                className="btn btn-primary"
                onClick={() => router.refresh()}
              >
                Muat ulang
              </button>
            )}
          </Empty>
        )
      ) : (
        <>
          <div className={'stats ' + (sending ? '' : 'payroll')}>
            {Object.entries(stats).map(([name, value]) => (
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
            {sending && (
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
              people.length ? (
                <Empty title="Tidak ada hasil">
                  <button
                    className="btn btn-primary"
                    onClick={() => {
                      search('')
                      setFilters([])
                    }}
                  >
                    Hapus filter
                  </button>
                </Empty>
              ) : (
                <Empty title="Belum ada karyawan di periode ini">
                  <Link
                    className="btn btn-primary"
                    href={canDirectory ? '/employees' : '/settings'}
                  >
                    {canDirectory ? 'Lihat karyawan' : 'Pengaturan profil'}
                  </Link>
                </Empty>
              )
            }
            headers={
              sending
                ? ['Karyawan', 'Gaji bersih', 'Status kirim', '']
                : ['Karyawan', 'Gaji kotor', 'Potongan', 'Gaji bersih', '']
            }
            render={(p) => (
              <Fragment key={p.id}>
                <tr
                  className="record"
                  onClick={() => expand(expanded === p.id ? '' : p.id)}
                >
                  <td>
                    {p.name}
                    <small>{p.job}</small>
                  </td>
                  {sending ? (
                    <>
                      <td>{money(p.net)}</td>
                      <td>
                        <span className="badge b-info">
                          {delivery[p.delivery]}
                        </span>
                      </td>
                    </>
                  ) : (
                    <>
                      <td>{money(p.gross)}</td>
                      <td>{money(p.deductions)}</td>
                      <td>{money(p.net)}</td>
                    </>
                  )}
                  <td>
                    <button
                      className="reveal"
                      aria-label={'Rincian ' + p.name}
                      aria-expanded={expanded === p.id}
                    />
                  </td>
                </tr>
                {expanded === p.id && (
                  <tr>
                    <td colSpan={sending ? 4 : 5}>
                      <div className="detail">
                        <dl>
                          {components.map((c) => (
                            <div key={c.id}>
                              <dt>{c.name}</dt>
                              <dd>{money(p.amounts?.[c.id])}</dd>
                            </div>
                          ))}
                          {sending && (
                            <>
                              <div>
                                <dt>Email</dt>
                                <dd>{p.email}</dd>
                              </div>
                              <div>
                                <dt>Rekening</dt>
                                <dd>
                                  {p.bank} {p.number}{' '}
                                  {p.number && <Copy value={p.number} />}
                                </dd>
                              </div>
                            </>
                          )}
                        </dl>
                        {editable && (sending || draft) && (
                          <button
                            className="btn btn-sm"
                            onClick={() => setAction(p)}
                          >
                            {sending ? 'Pratinjau dan kirim' : 'Ubah'}
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                )}
              </Fragment>
            )}
          />
        </>
      )}
      {action === 'new' && (
        <Form
          title="Buat periode baru"
          submit="Buat periode"
          close={close}
          onSave={async (f) => {
            const result = await post('period', {
              month,
              year,
              copy: !!f.copy,
            })
            return '/payroll?period=' + result.id
          }}
        >
          <Pick
            label="Bulan"
            value={month}
            choices={Object.fromEntries(monthNames.map((m, i) => [i + 1, m]))}
            onChange={setMonth}
          />
          <label className="field">
            Tahun
            <input
              type="number"
              className="input"
              min="2000"
              max="2100"
              value={year}
              onChange={(e) => setYear(e.target.value)}
              required
            />
          </label>
          <label>
            <input type="checkbox" name="copy" defaultChecked={!!selected} />{' '}
            Salin dari bulan lalu
          </label>
        </Form>
      )}
      {action === 'final' && (
        <Form
          title="Finalisasi periode"
          submit="Finalisasi"
          close={close}
          onSave={async () => {
            await post('finalize', { period: selected.id })
            return (canSend ? '/send' : '/payroll') + '?period=' + selected.id
          }}
        >
          <p>
            {label(selected)} · {people.length} karyawan · {total('net')}
          </p>
          <p>Gaji tidak dapat diubah setelah finalisasi.</p>
        </Form>
      )}
      {typeof action === 'object' && !sending && (
        <Form
          title={action.name}
          close={close}
          submit="Simpan"
          onSave={async (f) => {
            await post('amounts', {
              period: selected.id,
              id: action.id,
              amounts: amountsOf(f),
            })
          }}
        >
          <Amounts components={components} values={action.amounts} />
        </Form>
      )}
      {sending && action && (
        <Form
          title={action.name || 'Kirim slip gaji'}
          submit="Masukkan antrean"
          close={close}
          onSave={async () => {
            await post('send', { period: selected.id, id: action.id })
          }}
        >
          <p>
            {label(selected)} · {action.email || count('READY') + ' karyawan'}
          </p>
          {action.id && (
            <>
              <p>
                {action.job} · {action.bank} {action.number}{' '}
                {action.number && <Copy value={action.number} />}
              </p>
              <dl>
                {components.map((c) => (
                  <div key={c.id}>
                    <dt>{c.name}</dt>
                    <dd>{money(action.amounts?.[c.id])}</dd>
                  </div>
                ))}
              </dl>
              <b>Gaji bersih Rp {money(action.net)}</b>
            </>
          )}
        </Form>
      )}
    </>
  )
}
