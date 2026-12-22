import { useState } from 'react'
import { Head, Form, Input, Pick, post } from './controls'
import { rights, requiresPayroll } from '../lib/permissions.mjs'

function toggle(current, key) {
  const set = new Set(current)
  if (set.has(key)) {
    set.delete(key)
    if (key === 'payroll') requiresPayroll.forEach((item) => set.delete(item))
  } else {
    set.add(key)
    if (requiresPayroll.includes(key)) set.add('payroll')
  }
  return [...set]
}
const rows = {
  ...rights,
  owner: 'Kelola akun, peran, aktivitas dan skema database',
  profile: 'Kelola profil sendiri',
}

function Permission({ name, code, item, selected, change }) {
  const fixed = code === 'SUPER_ADMIN' || item === 'owner' || item === 'profile'
  const checked =
    code === 'SUPER_ADMIN' || item === 'profile' || selected.includes(item)
  return (
    <label className="permission">
      <input
        type="checkbox"
        aria-label={name + ' · ' + rows[item]}
        disabled={fixed}
        checked={checked}
        onChange={() => change(toggle(selected, item))}
      />
    </label>
  )
}
export default function Roles({ roles }) {
  const [draft, setDraft] = useState({})
  const [dialog, show] = useState('')
  const [fresh, setFresh] = useState([])
  const [mobile, select] = useState('ADMIN')
  const changes = roles.filter(
    (r) =>
      draft[r.code] &&
      Object.keys(rights).some(
        (key) => draft[r.code].includes(key) !== r.permissions.includes(key),
      ),
  )
  const total = changes.reduce((sum, r) => sum + r.members, 0)
  const options = Object.fromEntries(roles.map((r) => [r.code, r.name]))
  const save = async ({ name }) => {
    await post('roles', {
      changes:
        dialog === 'new'
          ? [{ name, permissions: fresh }]
          : changes.map(({ code, revision }) => ({
              code,
              revision,
              permissions: draft[code],
            })),
    })
  }
  return (
    <>
      <Head title="Peran & hak akses">
        <button
          className="btn btn-primary"
          disabled={!!changes.length}
          onClick={() => {
            setFresh([])
            show('new')
          }}
        >
          Tambah peran
        </button>
      </Head>
      <div className="role-mobile">
        <Pick
          label="Peran"
          compact
          choices={options}
          value={mobile}
          onChange={select}
        />
      </div>
      <div className="role-scroll">
        <table className="permissions">
          <thead>
            <tr>
              <th scope="col">Hak akses</th>
              {roles.map((r) => (
                <th
                  key={r.code}
                  scope="col"
                  className={r.code === mobile ? 'chosen' : ''}
                >
                  {r.name}
                  <small>{r.members} akun aktif</small>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(rows).map(([item, label]) => (
              <tr key={item}>
                <th scope="row">{label}</th>
                {roles.map((r) => (
                  <td
                    key={r.code}
                    className={r.code === mobile ? 'chosen' : ''}
                  >
                    <Permission
                      {...r}
                      item={item}
                      selected={draft[r.code] || r.permissions}
                      change={(value) =>
                        setDraft({ ...draft, [r.code]: value })
                      }
                    />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="role-note">
        Hak akses Super Admin dilindungi. Penggajian, slip, dan pengaturan slip
        memerlukan izin lihat gaji.
      </p>
      {!!changes.length && (
        <div className="role-save">
          <span>{changes.length} peran diubah</span>
          <button className="btn" onClick={() => setDraft({})}>
            Batal
          </button>
          <button className="btn btn-primary" onClick={() => show('review')}>
            Tinjau perubahan
          </button>
        </div>
      )}
      {dialog && (
        <Form
          title={dialog === 'new' ? 'Tambah peran' : 'Tinjau perubahan'}
          close={() => show('')}
          submit={dialog === 'new' ? 'Buat peran' : 'Simpan perubahan'}
          onSave={save}
        >
          {dialog === 'new' ? (
            <>
              <Input
                name="name"
                label="Nama peran"
                minLength={2}
                maxLength={48}
              />
              <div>
                {Object.entries(rights).map(([item, label]) => (
                  <div className="new-right" key={item}>
                    <Permission
                      name="Peran baru"
                      item={item}
                      selected={fresh}
                      change={setFresh}
                    />
                    {label}
                  </div>
                ))}
              </div>
              <small>Semua peran dapat mengelola profil sendiri.</small>
            </>
          ) : (
            <>
              {changes.map((r) => (
                <section key={r.code}>
                  <strong>
                    {r.name} · {r.members} akun aktif
                  </strong>
                  {Object.keys(rights)
                    .filter(
                      (k) =>
                        draft[r.code].includes(k) !== r.permissions.includes(k),
                    )
                    .map((k) => (
                      <p key={k}>
                        {draft[r.code].includes(k) ? 'Tambahkan' : 'Cabut'} ·{' '}
                        {rights[k]}
                      </p>
                    ))}
                </section>
              ))}
              <p>
                {total} akun aktif terdampak. Pengguna yang sedang masuk harus
                masuk kembali.
              </p>
            </>
          )}
        </Form>
      )}
    </>
  )
}
