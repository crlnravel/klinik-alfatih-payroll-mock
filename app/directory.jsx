'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { parse } from 'csv-parse/browser/esm/sync'
import {
  Head,
  InfoGroup,
  List,
  Pick,
  Form,
  Input,
  Search,
  FilterMenu,
  Empty,
  Copy,
  Amounts,
  amountsOf,
  money,
  statusNames,
  post,
} from './controls'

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
export default function Directory({ page, data, tabs }) {
  const router = useRouter()
  const [editing, edit] = useState(data.detail ? data.people[0] : null),
    [term, search] = useState(''),
    [statuses, setStatuses] = useState([]),
    [jobs, setJobs] = useState([]),
    [preview, showPreview] = useState(null),
    [chosen, choose] = useState([])
  const positions = Object.fromEntries(
    data.positions.map((p) => [p.id, p.name]),
  )
  const close = () => edit(null)
  const add = () => edit({ status: 'PERMANENT', is_active: true })
  if (page === 'positions')
    return (
      <>
        <Head title="Jabatan">
          {!!data.positions.length && (
            <button className="btn btn-primary" onClick={() => edit({})}>
              Tambah jabatan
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
                Tambah jabatan
              </button>
            </Empty>
          }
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
      {!data.detail && (
        <>
          <Head title="Karyawan">
            <button className="btn import-open" onClick={() => edit('import')}>
              Impor CSV
            </button>
            {!!data.people.length && (
              <button className="btn btn-primary" onClick={add}>
                Tambah karyawan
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
                    Hapus filter
                  </button>
                </Empty>
              ) : (
                <Empty title="Belum ada karyawan">
                  {data.positions.length ? (
                    <button className="btn btn-primary" onClick={add}>
                      Tambah karyawan
                    </button>
                  ) : (
                    <Link className="btn btn-primary" href="/positions">
                      Tambah jabatan
                    </Link>
                  )}
                </Empty>
              )
            }
            render={(p) => (
              <tr
                key={p.id}
                className="record"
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
                </td>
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
              </tr>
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
        </>
      )}
      {editing === 'import' ? (
        <Import positions={positions} close={close} />
      ) : (
        editing && (
          <Form
            title={data.detail ? null : 'Tambah karyawan'}
            close={data.detail ? undefined : close}
            hideSubmit={!!data.detail}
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
            {data.detail && (
              <Head title={data.people[0].name}>
                <button
                  type="button"
                  className="btn"
                  data-tour="preview"
                  aria-pressed={!!preview}
                  onClick={(e) => {
                    const form = e.currentTarget.form
                    if (preview) showPreview(null)
                    else if (form.reportValidity())
                      showPreview(Object.fromEntries(new FormData(form)))
                  }}
                >
                  {preview ? 'Kembali ke formulir' : 'Pratinjau'}
                </button>
                <button className="btn btn-primary" type="submit">
                  Simpan
                </button>
              </Head>
            )}
            {tabs}
            {preview && (
              <div className="person-groups">
                <InfoGroup
                  title="Identitas dan kontak"
                  fields={{
                    Kode: preview.code,
                    Nama: preview.name,
                    Email: preview.email,
                    'No. HP': preview.phone,
                  }}
                />
                <InfoGroup
                  title="Kepegawaian"
                  fields={{
                    Jabatan: positions[preview.position],
                    Status: statusNames[preview.status],
                    'Tanggal masuk': preview.joined,
                    'Karyawan aktif': preview.active ? 'Ya' : 'Tidak',
                  }}
                />
                <InfoGroup
                  title="Rekening bank"
                  fields={{
                    Bank: preview.bank,
                    'Nomor rekening': preview.number ? (
                      <>
                        {preview.number} <Copy value={preview.number} />
                      </>
                    ) : null,
                    'Atas nama': preview.holder,
                  }}
                />
                <InfoGroup
                  title="Komponen gaji bulanan"
                  fields={Object.fromEntries(
                    data.components.map((c) => [
                      c.name,
                      'Rp ' + money(preview['component-' + c.id]),
                    ]),
                  )}
                />
              </div>
            )}
            <div className="employee-fields" hidden={!!preview}>
              <fieldset>
                <legend>Identitas dan kontak</legend>
                <div className="grid2">
                  <Input name="code" label="Kode" initial={editing.code} />
                  <Input name="name" label="Nama" initial={editing.name} />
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
                </div>
              </fieldset>
              <fieldset>
                <legend>Kepegawaian</legend>
                <div className="grid2">
                  {data.positions.length ? (
                    <Pick
                      label="Jabatan"
                      name="position"
                      choices={positions}
                      value={editing.position || ''}
                      onChange={(position) => edit({ ...editing, position })}
                    />
                  ) : (
                    <div className="field">
                      <span>Jabatan</span>
                      <Link href="/positions">Tambah jabatan</Link>
                    </div>
                  )}
                  <Pick
                    label="Status"
                    name="status"
                    choices={statusNames}
                    value={editing.status}
                    onChange={(status) => edit({ ...editing, status })}
                  />
                  <Input
                    name="joined"
                    type="date"
                    label="Tanggal masuk"
                    initial={editing.joined}
                    required={false}
                  />
                  <label>
                    <input
                      type="checkbox"
                      name="active"
                      defaultChecked={editing.is_active}
                    />{' '}
                    Karyawan aktif
                  </label>
                </div>
              </fieldset>
              <fieldset>
                <legend>Rekening bank</legend>
                <div className="grid2">
                  <Input
                    name="bank"
                    required={!editing.id || !!data.people[0]?.bank}
                    label="Bank"
                    initial={editing.bank}
                  />
                  <div className="field">
                    <label htmlFor="account-number">Nomor rekening</label>
                    <div className="number-input">
                      <input
                        id="account-number"
                        className="input"
                        name="number"
                        required={!editing.id || !!data.people[0]?.number}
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
                  <Input
                    name="holder"
                    required={!editing.id || !!data.people[0]?.holder}
                    label="Atas nama"
                    initial={editing.holder}
                  />
                </div>
              </fieldset>
              <fieldset>
                <legend>Komponen gaji bulanan</legend>
                <Amounts
                  components={data.components}
                  values={editing.amounts}
                />
              </fieldset>
            </div>
          </Form>
        )
      )}
    </>
  )
}
