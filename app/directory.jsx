'use client'
import { Fragment, useState } from 'react'
import { parse } from 'csv-parse/browser/esm/sync'
import {
  Head,
  List,
  Pick,
  Form,
  Input,
  Search,
  Copy,
  Amounts,
  amountsOf,
  statusNames,
  post,
} from './controls'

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
          !row.kode ||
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
export default function Directory({ page, data }) {
  const [editing, edit] = useState(null),
    [term, search] = useState(''),
    [status, filter] = useState(''),
    [job, setJob] = useState(''),
    [expanded, expand] = useState(''),
    [chosen, choose] = useState([])
  const positions = Object.fromEntries(
    data.positions.map((p) => [p.id, p.name]),
  )
  const close = () => edit(null)
  if (page === 'positions')
    return (
      <>
        <Head title="Jabatan">
          <button className="btn btn-primary" onClick={() => edit({})}>
            Tambah jabatan
          </button>
        </Head>
        <List
          items={data.positions}
          unit="jabatan"
          headers={['Jabatan', 'Jumlah karyawan', '']}
          render={(p) => (
            <tr key={p.id}>
              <td>{p.name}</td>
              <td>{p.count}</td>
              <td>
                <button className="btn btn-sm" onClick={() => edit(p)}>
                  Ubah
                </button>
              </td>
            </tr>
          )}
        />
        {editing && (
          <Form
            close={close}
            title={editing.id ? 'Ubah jabatan' : 'Tambah jabatan'}
            submit="Simpan"
            onSave={async (f) => {
              await post('position', { ...f, id: editing.id })
            }}
          >
            <Input name="name" label="Jabatan" initial={editing.name} />
          </Form>
        )}
      </>
    )
  const people = data.people.filter(
    (p) =>
      (!job || p.position === job) &&
      (!status || p.status === status) &&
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
          Impor CSV
        </button>
        <button
          className="btn btn-primary"
          onClick={() => edit({ status: 'PERMANENT', is_active: true })}
        >
          Tambah karyawan
        </button>
      </Head>
      <div className="toolbar staff-filter">
        <Search value={term} set={search} />
        <div className="tabs">
          {Object.entries({ '': 'Semua', ...statusNames }).map(
            ([key, label]) => (
              <button
                key={key}
                aria-pressed={status === key}
                onClick={() => filter(key)}
              >
                {label}
              </button>
            ),
          )}
        </div>
        <Pick
          compact
          label="Jabatan"
          choices={{ '': 'Filter', ...positions }}
          value={job}
          onChange={setJob}
        />
      </div>
      <List
        key={term + job + status}
        items={people}
        unit="karyawan"
        headers={['Kode', 'Nama', 'Jabatan', 'Status', '']}
        render={(p) => (
          <Fragment key={p.id}>
            <tr
              className="record"
              data-status={p.is_active ? statusNames[p.status] : ''}
              onClick={() => expand(expanded === p.id ? '' : p.id)}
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
              <td>{p.name}</td>
              <td>{p.job}</td>
              <td>
                <span
                  className={
                    'badge ' + (p.status === 'TRAINEE' ? 'b-info' : '')
                  }
                >
                  {p.is_active ? statusNames[p.status] : 'Nonaktif'}
                </span>
              </td>
              <td>
                <button
                  className="reveal"
                  aria-expanded={expanded === p.id}
                  aria-label={'Rincian ' + p.name}
                />
              </td>
            </tr>
            {expanded === p.id && (
              <tr>
                <td colSpan={5}>
                  <div className="detail">
                    <dl>
                      <div>
                        <dt>Kode</dt>
                        <dd>{p.code}</dd>
                      </div>
                      {p.account_id !== undefined && (
                        <div>
                          <dt>Akun</dt>
                          <dd>
                            {p.account_id ? (
                              <a href={'/accounts/' + p.account_id}>
                                Detail akun
                              </a>
                            ) : (
                              'Belum ada akun'
                            )}
                          </dd>
                        </div>
                      )}
                      <div>
                        <dt>Rekening</dt>
                        <dd>
                          {p.bank}{' '}
                          {p.number && (
                            <>
                              ••••{p.number.slice(-4)} <Copy value={p.number} />
                            </>
                          )}
                        </dd>
                      </div>
                      <div>
                        <dt>Email</dt>
                        <dd>{p.email}</dd>
                      </div>
                    </dl>
                    <button className="btn btn-sm" onClick={() => edit(p)}>
                      Ubah
                    </button>
                  </div>
                </td>
              </tr>
            )}
          </Fragment>
        )}
      />
      {!!selected.length && (
        <div className="bulk">
          <button onClick={() => choose([])}>×</button>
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
          <Form
            title={editing.id ? 'Ubah karyawan' : 'Tambah karyawan'}
            close={close}
            submit="Simpan"
            onSave={async (f) => {
              await post('employee', {
                ...f,
                id: editing.id,
                is_active: !!f.active,
                amounts: amountsOf(f),
              })
            }}
          >
            <div className="grid2">
              <Input name="code" label="Kode" initial={editing.code} />
              <Input name="name" label="Nama" initial={editing.name} />
              <Pick
                label="Jabatan"
                name="position"
                choices={positions}
                value={editing.position || ''}
                onChange={(position) => edit({ ...editing, position })}
              />
              <Pick
                label="Status"
                name="status"
                choices={statusNames}
                value={editing.status}
                onChange={(status) => edit({ ...editing, status })}
              />
              <Input
                name="email"
                type="email"
                label="Email"
                initial={editing.email}
              />
              <Input
                name="phone"
                label="No. HP"
                initial={editing.phone}
                required={false}
              />
              <Input
                name="joined"
                type="date"
                label="Tanggal masuk"
                initial={editing.joined}
                required={false}
              />
              <Input name="bank" label="Bank" initial={editing.bank} />
              <div className="field">
                <label htmlFor="account-number">Nomor rekening</label>
                <div className="number-input">
                  <input
                    id="account-number"
                    className="input"
                    name="number"
                    required
                    inputMode="numeric"
                    pattern="[0-9]+"
                    value={editing.number || ''}
                    onChange={(e) =>
                      edit({ ...editing, number: e.target.value })
                    }
                  />
                  {editing.number && <Copy value={editing.number} />}
                </div>
              </div>
              <Input name="holder" label="Atas nama" initial={editing.holder} />
            </div>
            <label>
              <input
                type="checkbox"
                name="active"
                defaultChecked={editing.is_active}
              />{' '}
              Karyawan aktif
            </label>
            <h2>Komponen gaji bulanan</h2>
            <Amounts components={data.components} values={editing.amounts} />
          </Form>
        )
      )}
    </>
  )
}
