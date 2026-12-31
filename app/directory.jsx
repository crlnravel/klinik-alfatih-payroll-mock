'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { parse } from 'csv-parse/browser/esm/sync'
import {
  Head,
  List,
  Pick,
  Form,
  Input,
  Search,
  FilterMenu,
  Empty,
  Copy,
  Cards,
  Actions,
  Amounts,
  amountsOf,
  statusNames,
  post,
} from './controls'
import Icon from './icons'
import { rupiah } from '../lib/template.mjs'

const statusDots = {
  PERMANENT: '#1f9d47',
  TRAINEE: '#2f7ed8',
  PART_TIME: '#d99a00',
  CONTRACT: '#8a5cd6',
}

function Import({ positions, close }) {
  const [people, set] = useState([]),
    [message, show] = useState('')
  async function read(file) {
    set([])
    show('')
    if (!file) return
    try {
      if (file.size > 1048576) throw Error('Ukuran maksimum 1 MB.')
      const text = await file.text()
      const records = parse(text, {
        columns: true,
        bom: true,
        trim: true,
        skip_empty_lines: true,
        delimiter: text.split('\n')[0].includes(';') ? ';' : ',',
      })
      if (!records.length || records.length > 500)
        throw Error('Pilih 1–500 baris.')
      const data = records.map((row, i) => {
        const position = Object.keys(positions).find(
          (id) => positions[id].toLowerCase() === row.jabatan?.toLowerCase(),
        )
        const status = Object.keys(statusNames).find(
          (id) => statusNames[id].toLowerCase() === row.status?.toLowerCase(),
        )
        if (
          !position ||
          !status ||
          !row.nama ||
          !row.email ||
          !row.bank ||
          !row.atas_nama ||
          !/^\d+$/.test(row.rekening)
        )
          throw Error('Periksa baris ' + (i + 2) + ' dan nama jabatan.')
        return {
          code: row.kode,
          name: row.nama,
          position,
          status,
          email: row.email,
          bank: row.bank,
          number: row.rekening,
          holder: row.atas_nama,
        }
      })
      set(data)
      show(
        data.length +
          ' karyawan — ' +
          data
            .slice(0, 3)
            .map((p) => p.name)
            .join(', '),
      )
    } catch (e) {
      show(e.code ? 'Format CSV tidak valid.' : e.message)
    }
  }
  return (
    <Form
      close={close}
      title="Tambah karyawan via CSV"
      disabled={!people.length}
      submit="Impor karyawan"
      onSave={async () => {
        await post('import', { people })
      }}
    >
      <a href="/karyawan.csv" download>
        Unduh templat CSV
      </a>
      <input
        type="file"
        accept=".csv"
        aria-label="File CSV"
        onChange={(e) => read(e.target.files[0])}
      />
      <p role="status">{message}</p>
    </Form>
  )
}
export default function Directory({ page, data, canAccounts }) {
  const router = useRouter()
  const [term, search] = useState(''),
    [statuses, setStatuses] = useState([]),
    [jobs, setJobs] = useState([]),
    [editing, edit] = useState(null),
    [chosen, choose] = useState([])
  const positions = Object.fromEntries(
    data.positions.map((p) => [p.id, p.name]),
  )
  if (data.detail)
    return (
      <Employee
        person={data.people[0]}
        data={data}
        positions={positions}
        canAccounts={canAccounts}
      />
    )
  const close = () => edit(null)
  const add = () => edit({ status: 'PERMANENT', is_active: true })
  if (page === 'positions')
    return (
      <>
        <Head title="Jabatan">
          {!!data.positions.length && (
            <button className="btn btn-primary" onClick={() => edit({})}>
              <Icon name="plus" />
              <span>Tambah jabatan</span>
            </button>
          )}
        </Head>
        <List
          items={data.positions}
          unit="jabatan"
          headers={['Jabatan', 'Jumlah karyawan', '']}
          empty={
            <Empty title="Belum ada jabatan">
              <button className="btn btn-primary" onClick={() => edit({})}>
                <Icon name="plus" />
                <span>Tambah jabatan</span>
              </button>
            </Empty>
          }
          render={(p) => (
            <tr key={p.id}>
              <td>{p.name}</td>
              <td>{p.count}</td>
              <td>
                <div className="row-actions">
                  <button
                    className="btn btn-sm"
                    aria-label={'Ubah ' + p.name}
                    onClick={() => edit(p)}
                  >
                    <Icon name="pencil" />
                    <span>Ubah</span>
                  </button>
                  <button
                    className="btn btn-sm btn-danger"
                    aria-label={'Hapus ' + p.name}
                    onClick={() => edit({ ...p, removing: true })}
                  >
                    <Icon name="trash" />
                    <span>Hapus</span>
                  </button>
                </div>
              </td>
            </tr>
          )}
        />
        {editing?.removing ? (
          <Form
            close={close}
            title={'Hapus jabatan ' + editing.name + '?'}
            submit={editing.used ? null : 'Hapus jabatan'}
            onSave={async () => {
              await post('position-delete', { id: editing.id })
            }}
          >
            <p className="remove-message">
              {editing.used
                ? `Dipakai ${editing.used} karyawan. Ganti jabatan mereka untuk menghapusnya.`
                : 'Jabatan yang dihapus tidak dapat dikembalikan.'}
            </p>
          </Form>
        ) : (
          editing && (
            <Form
              close={close}
              guide="position"
              title={editing.id ? 'Ubah jabatan' : 'Tambah jabatan'}
              submit="Simpan"
              onSave={async (f) => {
                await post('position', { ...f, id: editing.id })
              }}
            >
              <Input name="name" label="Jabatan" initial={editing.name} />
            </Form>
          )
        )}
      </>
    )
  const people = data.people.filter(
    (p) =>
      (!jobs.length || jobs.includes(String(p.position))) &&
      (!statuses.length || statuses.includes(p.status)) &&
      [p.code, p.name, p.job, p.email]
        .join(' ')
        .toLowerCase()
        .includes(term.toLowerCase()),
  )
  const selected = people.filter((p) => chosen.includes(p.id))
  return (
    <>
      <Head title="Karyawan">
        <button className="btn import-open" onClick={() => edit('import')}>
          <Icon name="upload" />
          <span>Impor CSV</span>
        </button>
        {!!data.people.length && (
          <button className="btn btn-primary" onClick={add}>
            <Icon name="plus" />
            <span>Tambah karyawan</span>
          </button>
        )}
      </Head>
      <div className="toolbar">
        <Search
          value={term}
          set={search}
          placeholder="Cari nama, kode, atau email"
        />
        <FilterMenu
          label="Status"
          choices={statusNames}
          dots={statusDots}
          value={statuses}
          onChange={setStatuses}
        />
        <FilterMenu
          label="Jabatan"
          choices={positions}
          value={jobs}
          onChange={setJobs}
        />
      </div>
      <List
        key={[term, jobs, statuses].join('|')}
        items={people}
        unit="karyawan"
        headers={['Kode', 'Nama', 'Jabatan', 'Status']}
        empty={
          data.people.length ? (
            <Empty title="Tidak ada hasil">
              <button
                className="btn btn-primary"
                onClick={() => {
                  search('')
                  setStatuses([])
                  setJobs([])
                }}
              >
                <Icon name="x" />
                <span>Hapus filter</span>
              </button>
            </Empty>
          ) : (
            <Empty title="Belum ada karyawan">
              {data.positions.length ? (
                <button className="btn btn-primary" onClick={add}>
                  <Icon name="plus" />
                  <span>Tambah karyawan</span>
                </button>
              ) : (
                <Link className="btn btn-primary" href="/positions">
                  <Icon name="plus" />
                  <span>Tambah jabatan</span>
                </Link>
              )}
            </Empty>
          )
        }
        render={(p) => (
          <tr
            key={p.id}
            className={'record' + (p.own ? ' mine' : '')}
            data-status={p.is_active ? statusNames[p.status] : ''}
            onClick={(e) => {
              if (!e.target.closest('input,a'))
                router.push('/employees/' + p.id)
            }}
          >
            <td className="code">
              <input
                type="checkbox"
                aria-label={'Pilih ' + p.name}
                checked={chosen.includes(p.id)}
                onClick={(e) => e.stopPropagation()}
                onChange={(e) =>
                  choose(
                    e.target.checked
                      ? [...chosen, p.id]
                      : chosen.filter((id) => id !== p.id),
                  )
                }
              />
              <span>{p.code}</span>
            </td>
            <td>
              <Link className="account-name" href={'/employees/' + p.id}>
                {p.name}
              </Link>
              {p.own && <span className="you">Anda</span>}
            </td>
            <td>{p.job}</td>
            <td>
              <span
                className={'badge ' + (p.status === 'TRAINEE' ? 'b-info' : '')}
              >
                {p.is_active ? statusNames[p.status] : 'Nonaktif'}
              </span>
            </td>
          </tr>
        )}
      />
      {!!selected.length && (
        <div className="bulk">
          <button aria-label="Batalkan pilihan" onClick={() => choose([])}>
            ×
          </button>
          <span>{selected.length} dipilih</span>
          <Copy
            label="Salin email"
            value={selected.map((p) => p.email).join(', ')}
          />
        </div>
      )}
      {editing === 'import' ? (
        <Import positions={positions} close={close} />
      ) : (
        editing && (
          <AddEmployee person={editing} positions={positions} close={close} />
        )
      )}
    </>
  )
}

const steps = ['Identitas', 'Kepegawaian', 'Rekening']

// A new person is filled in one part at a time and saved at the end. The parts
// not on screen are disabled, so only the visible one is checked and read.
function AddEmployee({ person, positions, close }) {
  const [step, setStep] = useState(0)
  const answers = useRef([]),
    body = useRef(null)
  const last = step === steps.length - 1
  useEffect(() => {
    if (step)
      body.current
        .querySelector('fieldset:not([hidden]) :is(input.input, button)')
        ?.focus()
  }, [step])
  return (
    <Form
      title="Tambah karyawan"
      guide="employee"
      close={close}
      submit={last ? 'Simpan dan isi gaji' : 'Lanjut'}
      back={step ? () => setStep(step - 1) : undefined}
      onSave={async (fields) => {
        if (step === 1 && !fields.position) throw Error('Pilih jabatan.')
        answers.current[step] = fields
        if (!last) {
          setStep(step + 1)
          return false
        }
        const all = Object.assign({}, ...answers.current)
        const { id } = await post('employee', {
          ...all,
          is_active: !!all.active,
        })
        return `/employees/${id}?tab=gaji`
      }}
    >
      <ol className="steps">
        {steps.map((name, i) => (
          <li key={name} aria-current={i === step ? 'step' : undefined}>
            {name}
          </li>
        ))}
      </ol>
      <div className="wizard" ref={body}>
        <EmployeeFields person={person} positions={positions} step={step} />
      </div>
    </Form>
  )
}

function EmployeeFields({ person, positions, account, step }) {
  const part = (n) =>
    step === undefined ? {} : { hidden: step !== n, disabled: step !== n }
  const [position, setPosition] = useState(person.position || ''),
    [status, setStatus] = useState(person.status),
    [number, setNumber] = useState(person.number || '')
  // Older records may have no bank details yet; don't block saving them.
  const need = (key) => !person.id || !!person[key]
  return (
    <div className="employee-fields">
      <fieldset {...part(0)}>
        <legend>Identitas dan kontak</legend>
        <div className="grid2">
          <Input name="name" label="Nama" initial={person.name} />
          <Input
            name="email"
            type="email"
            label="Email"
            initial={person.email}
          />
          <Input
            name="phone"
            label="No. HP"
            initial={person.phone}
            required={false}
          />
          {account}
        </div>
      </fieldset>
      <fieldset {...part(1)}>
        <legend>Kepegawaian</legend>
        <div className="grid2">
          {Object.keys(positions).length ? (
            <Pick
              label="Jabatan"
              name="position"
              choices={positions}
              value={position}
              onChange={setPosition}
            />
          ) : (
            <div className="field">
              <span>Jabatan</span>
              <Link href="/positions">
                <Icon name="plus" />
                <span>Tambah jabatan</span>
              </Link>
            </div>
          )}
          <Pick
            label="Status"
            name="status"
            choices={statusNames}
            value={status}
            onChange={setStatus}
          />
          <Input
            name="joined"
            type="date"
            label="Tanggal masuk"
            initial={person.joined}
            required={false}
          />
          <label>
            <input
              type="checkbox"
              name="active"
              defaultChecked={person.is_active}
            />{' '}
            Karyawan aktif
          </label>
        </div>
      </fieldset>
      <fieldset {...part(2)}>
        <legend>Rekening bank</legend>
        <div className="grid2">
          <Input
            name="bank"
            required={need('bank')}
            label="Bank"
            initial={person.bank}
          />
          <div className="field">
            <label htmlFor="account-number">Nomor rekening</label>
            <div className="number-input">
              <input
                id="account-number"
                className="input"
                name="number"
                required={need('number')}
                inputMode="numeric"
                pattern="[0-9]+"
                value={number}
                onChange={(e) => setNumber(e.target.value)}
              />
              {number && <Copy value={number} />}
            </div>
          </div>
          <Input
            name="holder"
            required={need('holder')}
            label="Atas nama"
            initial={person.holder}
          />
        </div>
      </fieldset>
    </div>
  )
}

// One employee: their data and their monthly salary, each saved on its own.
function Employee({ person, data, positions, canAccounts }) {
  const gaji = data.tab === 'gaji'
  const [removing, remove] = useState(false),
    [amounts, setAmounts] = useState(person.amounts || {})
  // Lembur and the like are entered per month on Slip gaji, not here.
  const fixed = data.components.filter((c) => !c.monthly)
  const total = (type) =>
    fixed
      .filter((c) => c.type === type)
      .reduce((s, c) => s + (Number(amounts[c.id]) || 0), 0)
  const account = canAccounts && (person.account_id || person.is_active) && (
    <div className="field">
      <span>Akun</span>
      {person.account_id ? (
        <Link className="linked" href={'/accounts/' + person.account_id}>
          {person.account_email}
        </Link>
      ) : (
        <Link className="linked" href={'/accounts?employee=' + person.id}>
          Buat akun
        </Link>
      )}
    </div>
  )
  return (
    <>
      <Form
        key={data.tab}
        guide={gaji ? 'salary' : undefined}
        submit="Simpan"
        hideSubmit
        onSave={async (f) => {
          if (gaji)
            await post('salary', { id: person.id, amounts: amountsOf(f) })
          else
            await post('employee', {
              ...f,
              id: person.id,
              is_active: !!f.active,
            })
        }}
      >
        <Head title={person.name}>
          <button className="btn btn-primary" type="submit">
            <Icon name="check" />
            <span>Simpan</span>
          </button>
        </Head>
        <nav className="subnav" aria-label="Data karyawan">
          <Link
            href={'/employees/' + person.id}
            aria-current={gaji ? undefined : 'page'}
          >
            Data
          </Link>
          <Link
            href={`/employees/${person.id}?tab=gaji`}
            aria-current={gaji ? 'page' : undefined}
          >
            Gaji
          </Link>
        </nav>
        {gaji ? (
          <>
            <Cards
              items={{
                'Pendapatan tetap': rupiah(total('EARNING')),
                'Potongan tetap': rupiah(total('DEDUCTION')),
                'Bersih tetap': rupiah(total('EARNING') - total('DEDUCTION')),
              }}
            />
            <div
              className="employee-fields"
              onInput={(e) => {
                const id = e.target.name?.replace('component-', '')
                if (id) setAmounts({ ...amounts, [id]: e.target.value })
              }}
            >
              {[
                ['EARNING', 'Pendapatan'],
                ['DEDUCTION', 'Potongan'],
              ].map(([type, title]) => (
                <fieldset key={type}>
                  <legend>{title}</legend>
                  <Amounts
                    components={fixed.filter((c) => c.type === type)}
                    values={person.amounts}
                  />
                </fieldset>
              ))}
            </div>
          </>
        ) : (
          <EmployeeFields
            person={person}
            positions={positions}
            account={account}
          />
        )}
      </Form>
      {!gaji && !person.own && (canAccounts || !person.has_account) && (
        <Actions
          items={[
            {
              title: 'Hapus karyawan',
              button: 'Hapus',
              icon: 'trash',
              danger: true,
              run: () => remove(true),
            },
          ]}
        />
      )}
      {removing && (
        <Form
          title={'Hapus ' + person.name + '?'}
          submit="Hapus karyawan"
          close={() => remove(false)}
          onSave={async () => {
            await post('employee-delete', { id: person.id })
            return '/employees'
          }}
        >
          {person.has_account && (
            <div className="warning">
              <b>Akunnya ikut dihapus</b>
              <span>{person.account_email}</span>
            </div>
          )}
          <p className="remove-message">
            Data karyawan tidak dapat dikembalikan. Riwayat slip gaji tetap
            tersimpan.
          </p>
        </Form>
      )}
    </>
  )
}
