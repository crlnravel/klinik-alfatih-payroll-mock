'use client'
import { useState, useEffect } from 'react'
import {
  Head,
  Pick,
  Form,
  Input,
  List,
  Search,
  roleNames,
  post,
} from './controls'
import Directory from './directory'
import Payroll from './payroll'

const titles = {
  employees: 'Karyawan',
  positions: 'Jabatan',
  payroll: 'Penggajian',
  send: 'Kirim slip gaji',
  settings: 'Pengaturan',
  accounts: 'Akun',
}
function Accounts({ user, data }) {
  const [editing, edit] = useState(null),
    [term, search] = useState(''),
    [role, select] = useState('')
  const people = data.people.filter(
    (p) =>
      (!role || p.role === role) &&
      [p.name, p.email].join(' ').toLowerCase().includes(term.toLowerCase()),
  )
  return (
    <>
      <Head title="Akun">
        <button
          className="btn btn-primary"
          onClick={() => edit({ role: 'VIEWER', is_active: true })}
        >
          Tambah akun
        </button>
      </Head>
      <div className="toolbar">
        <Search value={term} set={search} />
        <Pick
          compact
          label="Peran"
          value={role}
          choices={{ '': 'Semua peran', ...roleNames }}
          onChange={select}
        />
      </div>
      <List
        items={people}
        key={term + role}
        unit="akun"
        headers={['Nama', 'Peran', 'Status', '']}
        render={(p) => (
          <tr key={p.id}>
            <td>
              {p.name}
              <small>{p.email}</small>
            </td>
            <td>{roleNames[p.role]}</td>
            <td>
              <span className={'badge ' + (p.is_active ? 'b-success' : '')}>
                {p.is_active ? 'Aktif' : 'Nonaktif'}
              </span>
            </td>
            <td className="num">
              {p.id === user.id ? (
                <a href="/profile">Profil saya</a>
              ) : (
                <button className="btn btn-sm" onClick={() => edit(p)}>
                  Ubah
                </button>
              )}
            </td>
          </tr>
        )}
      />
      <details className="panel">
        <summary>Hak akses per peran</summary>
        <dl>
          <div>
            <dt>Viewer</dt>
            <dd>Lihat gaji dan rinciannya tanpa data bank atau kontak.</dd>
          </div>
          <div>
            <dt>Admin</dt>
            <dd>Kelola karyawan, jabatan, penggajian, slip, dan pengaturan.</dd>
          </div>
          <div>
            <dt>Super Admin</dt>
            <dd>Semua akses Admin, pengelolaan akun, dan skema database.</dd>
          </div>
        </dl>
      </details>
      <details className="panel">
        <summary>Aktivitas akun</summary>
        {data.events.map((e, i) => (
          <p key={i}>
            {new Date(e.created_at).toLocaleString('id-ID', {
              timeZone: 'Asia/Jakarta',
            })}{' '}
            WIB · {e.actor} · {e.action} · {e.target}
          </p>
        ))}
      </details>
      {editing && (
        <Form
          title={editing.id ? 'Ubah akun' : 'Tambah akun'}
          close={() => edit(null)}
          submit="Simpan"
          onSave={async (f) => {
            await post('accounts', { ...f, id: editing.id, active: !!f.active })
          }}
        >
          <Input
            name="name"
            label="Nama"
            initial={editing.name}
            maxLength={100}
          />
          <Input
            name="email"
            type="email"
            label="Email"
            initial={editing.email}
          />
          <Pick
            label="Peran"
            name="role"
            value={editing.role}
            choices={roleNames}
            onChange={(role) => edit({ ...editing, role })}
          />
          <Input
            name="password"
            type="password"
            minLength={12}
            maxLength={128}
            required={!editing.id}
            autoComplete="new-password"
            label={
              editing.id
                ? 'Kata sandi baru (opsional)'
                : 'Kata sandi (minimal 12 karakter)'
            }
          />
          <label className="check">
            <input
              type="checkbox"
              name="active"
              defaultChecked={editing.is_active}
            />
            Akun aktif
          </label>
          {editing.id && (
            <small>
              Menyimpan perubahan akan mengakhiri semua sesi akun ini.
            </small>
          )}
        </Form>
      )}
    </>
  )
}
function Settings({ data }) {
  const [error, set] = useState('')
  const fields = {
    clinic_name: 'Nama klinik',
    slip_signer_title: 'Jabatan penandatangan',
    slip_signer_name: 'Nama penandatangan',
    email_subject: 'Subjek email',
  }
  return (
    <form
      className="editor"
      onSubmit={async (e) => {
        e.preventDefault()
        try {
          await post('settings', Object.fromEntries(new FormData(e.target)))
          set('Tersimpan.')
        } catch (err) {
          set(err.message)
        }
      }}
    >
      <Head title="Pengaturan">
        <button className="btn btn-primary">Simpan</button>
      </Head>
      {error && <p role="status">{error}</p>}
      <div className="grid2">
        {Object.entries(fields).map(([name, label]) => (
          <Input
            key={name}
            name={name}
            label={label}
            initial={data.settings[name]}
          />
        ))}
      </div>
      <label className="field">
        Isi email
        <textarea
          name="email_body"
          className="input"
          defaultValue={data.settings.email_body}
          rows={7}
          required
        />
      </label>
      <small>{'Variabel email — {{nama}}, {{bulan}}, {{tahun}}'}</small>
    </form>
  )
}
export default function Dashboard({ user, page, data, allowed }) {
  const [open, toggle] = useState(false)
  useEffect(() => {
    function restore(e) {
      if (e.persisted) location.reload()
    }
    window.addEventListener('pageshow', restore)
    return () => window.removeEventListener('pageshow', restore)
  }, [])
  if (!user)
    return (
      <main className="main login">
        <div className="brand">
          <i />
          Klinik Al Fatih
        </div>
        <Form
          title="Masuk"
          submit="Masuk"
          onSave={async (f) => {
            await post('login', f)
            return '/'
          }}
        >
          <Input
            label="Email"
            name="email"
            type="email"
            autoComplete="username"
          />
          <Input
            label="Kata sandi"
            name="password"
            type="password"
            autoComplete="current-password"
          />
        </Form>
      </main>
    )
  return (
    <>
      <header>
        <div className="bar">
          <a className="brand" href="/menu">
            <i />
            Klinik Al Fatih
          </a>
          <button
            className="menu-toggle btn"
            aria-expanded={open}
            onClick={() => toggle(!open)}
          >
            Menu
          </button>
          <nav>
            {Object.entries(titles)
              .filter(([key]) => allowed.includes(key))
              .map(([key, label]) => (
                <a
                  key={key}
                  className={key === page ? 'on' : ''}
                  href={'/' + key}
                >
                  {label}
                </a>
              ))}
          </nav>
          <details className="account">
            <summary>{roleNames[user.role]}</summary>
            <div>
              <a href="/profile">Profil saya</a>
              <a href="/menu">Menu utama</a>
              {allowed.includes('accounts') && (
                <a href="/schema">Skema database</a>
              )}
              <button
                className="btn btn-link"
                onClick={async () => {
                  await post('logout')
                  location.replace('/login')
                }}
              >
                Keluar
              </button>
            </div>
          </details>
        </div>
      </header>
      <main className={'main workspace ' + page}>
        {page === 'accounts' && <Accounts user={user} data={data} />}
        {page === 'settings' && <Settings data={data} />}
        {page === 'menu' && (
          <>
            <h1>Menu utama</h1>
            <div className="grid2">
              {Object.entries(titles)
                .filter(([k]) => allowed.includes(k))
                .map(([k, v]) => (
                  <a key={k} className="btn" href={'/' + k}>
                    {v}
                  </a>
                ))}
              {allowed.includes('accounts') && (
                <a className="btn" href="/schema">
                  Skema database
                </a>
              )}
            </div>
          </>
        )}
        {page === 'profile' && (
          <>
            <Head
              title={user.name}
              context={
                <p>
                  {user.email} · {roleNames[user.role]}
                </p>
              }
            />
            <Form
              title="Ubah kata sandi"
              submit="Simpan dan keluar"
              onSave={async (fields) => {
                await post('password', fields)
                return '/login'
              }}
            >
              <Input
                name="current"
                type="password"
                label="Kata sandi saat ini"
                autoComplete="current-password"
              />
              <Input
                name="password"
                type="password"
                label="Kata sandi baru"
                minLength={12}
                maxLength={128}
                autoComplete="new-password"
              />
            </Form>
          </>
        )}
        {['employees', 'positions'].includes(page) && (
          <Directory page={page} data={data} />
        )}
        {['payroll', 'send'].includes(page) && (
          <Payroll
            sending={page === 'send'}
            data={data}
            editable={allowed.includes('send')}
          />
        )}
      </main>
    </>
  )
}
