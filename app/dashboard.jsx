'use client'
import { useState, useEffect } from 'react'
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
  post,
} from './controls'
import Tour from './tour'
import Directory from './directory'
import Payroll from './payroll'
import Roles from './roles'
import { rights } from '../lib/permissions.mjs'

import { InfoGroup } from './controls'
import Header, { Sections, Subnav } from './navigation'

const eventLabels = {
  LOGIN: 'Masuk',
  ROLE_CREATE: 'Peran dibuat',
  ROLE_DELETE: 'Peran dihapus',
  ROLE_UPDATE: 'Hak akses diubah',
  LOGOUT: 'Keluar',
  CREATE: 'Akun dibuat',
  UPDATE: 'Akun diubah',
  PASSWORD_CHANGE: 'Kata sandi diubah',
}
function Activity({ data }) {
  const router = useRouter()
  const [term, search] = useState(data.q),
    [actions, setActions] = useState(data.actions)
  function filter(page = 1, selected = actions, q = term) {
    router.replace(
      '/accounts/activity?' +
        new URLSearchParams({ q, action: selected.join(','), page }),
      { scroll: false },
    )
  }
  useEffect(() => {
    if (term.trim() === data.q) return
    const timer = setTimeout(() => filter(1), 300)
    return () => clearTimeout(timer)
  }, [term, actions])
  return (
    <>
      <Head title="Aktivitas akun" />
      <div className="toolbar">
        <Search value={term} set={search} placeholder="Cari nama pengguna" />
        <FilterMenu
          label="Aktivitas"
          choices={eventLabels}
          value={actions}
          onChange={(selected) => {
            setActions(selected)
            filter(1, selected)
          }}
        />
      </div>
      <List
        items={data.events}
        pagination={{ total: data.total, current: data.current, go: filter }}
        unit="aktivitas"
        headers={['Waktu (WIB)', 'Aktivitas', 'Oleh']}
        empty={
          data.q || data.actions.length ? (
            <Empty title="Tidak ada hasil">
              <button
                className="btn btn-primary"
                onClick={() => {
                  search('')
                  setActions([])
                  filter(1, [], '')
                }}
              >
                Hapus filter
              </button>
            </Empty>
          ) : (
            <Empty title="Belum ada aktivitas">
              <Link className="btn btn-primary" href="/accounts">
                Lihat akun
              </Link>
            </Empty>
          )
        }
        render={(e) => (
          <tr key={e.id}>
            <td>{e.time}</td>
            <td>
              {eventLabels[e.action] || e.action}
              {e.target && <span> · {e.target}</span>}
            </td>
            <td>{e.actor}</td>
          </tr>
        )}
      />
    </>
  )
}
function Accounts({ user, data, tabs }) {
  const router = useRouter()
  const [taken, setTaken] = useState(false)
  const roleNames = Object.fromEntries(data.roles.map((r) => [r.code, r.name]))
  const chosen = data.choices.find((e) => e.id === data.createFor)
  const [editing, edit] = useState(
      chosen
        ? {
            employee_id: chosen.id,
            role: roleNames.VIEWER ? 'VIEWER' : '',
            is_active: true,
          }
        : null,
    ),
    [term, search] = useState(''),
    [roles, setRoles] = useState([])
  const people = data.people.filter(
    (p) =>
      (!roles.length || roles.includes(p.role)) &&
      [p.name, p.email, p.employee_code, p.full_name]
        .join(' ')
        .toLowerCase()
        .includes(term.toLowerCase()),
  )
  const account = data.people[0]
  const options = Object.fromEntries(
    data.choices.map((e) => [e.id, e.full_name + ' · ' + e.employee_code]),
  )
  return (
    <>
      {data.detail ? (
        <>
          <Head title={account.name}>
            {account.id === user.id ? (
              <Link className="btn btn-primary" href="/settings">
                Pengaturan profil
              </Link>
            ) : (
              <button className="btn btn-primary" onClick={() => edit(account)}>
                Ubah akun
              </button>
            )}
          </Head>
          {tabs}
          <div className="person-groups">
            <InfoGroup
              title="Akses akun"
              fields={{
                'Email masuk': account.email,
                Peran: roleNames[account.role],
                'Status akun': account.is_active ? 'Aktif' : 'Nonaktif',
                'Tanggal dibuat': account.created,
                'Terakhir masuk (WIB)': account.last_login || 'Belum pernah',
              }}
            />
            <InfoGroup
              title="Karyawan terhubung"
              fields={{
                Nama: account.full_name,
                Kode: account.employee_code,
                Jabatan: account.job,
                'Status karyawan': account.employed ? 'Aktif' : 'Nonaktif',
              }}
            />
          </div>
        </>
      ) : (
        <>
          <Head title="Daftar akun">
            <button
              className="btn btn-primary"
              onClick={() =>
                data.choices.length
                  ? edit({
                      role: roleNames.VIEWER ? 'VIEWER' : '',
                      is_active: true,
                      employee_id: '',
                    })
                  : setTaken(true)
              }
            >
              Tambah akun
            </button>
          </Head>
          <div className="toolbar">
            <Search
              value={term}
              set={search}
              placeholder="Cari nama atau email"
            />
            <FilterMenu
              label="Peran"
              value={roles}
              choices={roleNames}
              onChange={setRoles}
            />
          </div>
          <List
            items={people}
            key={[term, roles].join('|')}
            unit="akun"
            empty={
              <Empty title="Tidak ada hasil">
                <button
                  className="btn btn-primary"
                  onClick={() => {
                    search('')
                    setRoles([])
                  }}
                >
                  Hapus filter
                </button>
              </Empty>
            }
            headers={['Nama', 'Peran', 'Status', '']}
            render={(p) => (
              <tr
                key={p.id}
                className="person-row"
                onClick={(e) => {
                  if (!e.target.closest('a,button,input'))
                    router.push('/accounts/' + p.id)
                }}
              >
                <td>
                  <Link className="account-name" href={'/accounts/' + p.id}>
                    {p.name}
                  </Link>
                  <small>{p.email}</small>
                </td>
                <td>{roleNames[p.role]}</td>
                <td>
                  <span className={'badge ' + (p.is_active ? 'b-success' : '')}>
                    {p.is_active ? 'Aktif' : 'Nonaktif'}
                  </span>
                </td>
                <td className="num">
                  <Link className="btn btn-sm" href={'/accounts/' + p.id}>
                    Detail
                  </Link>
                </td>
              </tr>
            )}
          />
        </>
      )}
      {taken && (
        <Form
          title="Semua karyawan sudah punya akun"
          close={() => setTaken(false)}
          submit="Tambah karyawan"
          onSave={async () => '/employees'}
        />
      )}
      {editing && (
        <Form
          title={editing.id ? 'Ubah akun' : 'Tambah akun'}
          close={() =>
            chosen ? location.assign('/employees/' + chosen.id) : edit(null)
          }
          submit="Simpan"
          onSave={async (f) => {
            await post('accounts', {
              ...f,
              id: editing.id,
              active: !!f.active,
            })
            if (chosen) return '/employees/' + f.employee_id
          }}
        >
          <Pick
            name="employee_id"
            label="Karyawan"
            choices={{ '': 'Pilih karyawan', ...options }}
            value={editing.employee_id}
            onChange={(employee_id) => edit({ ...editing, employee_id })}
          />
          <Input
            key={editing.id || editing.employee_id}
            name="name"
            label="Nama tampilan"
            initial={
              editing.name ||
              data.choices.find((e) => e.id === editing.employee_id)?.full_name
            }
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
          <small>
            {!editing.role
              ? 'Pilih peran untuk akun ini.'
              : editing.role === 'SUPER_ADMIN'
                ? 'Semua akses, termasuk pengelolaan pengguna dan peran.'
                : data.roles
                    .find((r) => r.code === editing.role)
                    ?.permissions.map((key) => rights[key])
                    .join(' · ') || 'Hanya profil pribadi'}
          </small>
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
      <Head title="Pengaturan slip gaji">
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
  const tabs =
    data.detail && allowed.includes('accounts') ? (
      <PersonTabs page={page} person={data.people[0]} />
    ) : null
  return (
    <>
      <Header page={page} user={user} allowed={allowed} />
      <Tour
        user={user}
        allowed={allowed}
        period={data.selected?.id || data.period}
        page={data.detail ? page + '/detail' : page}
      />
      <main
        key={[page, data.detail, data.selected?.id].join()}
        className={
          'main workspace ' + (page === 'accounts/activity' ? 'activity' : page)
        }
      >
        {data.detail && <Breadcrumbs page={page} person={data.people[0]} />}
        {!data.detail && (
          <Subnav
            page={page}
            allowed={allowed}
            period={data.selected?.id || data.period}
          />
        )}
        {page === 'accounts/roles' && <Roles roles={data.roles} />}
        {page === 'accounts/activity' && <Activity data={data} />}
        {page === 'accounts' && (
          <Accounts tabs={tabs} user={user} data={data} />
        )}
        {page === 'payroll/settings' && <Settings data={data} />}
        {page === 'menu' && (
          <>
            <h1>Menu utama</h1>
            <Sections page={page} allowed={allowed} />
          </>
        )}
        {page === 'settings' && (
          <>
            <Head
              title="Pengaturan profil"
              context={
                <p>
                  {user.name} · {user.email} · {user.role_name}
                </p>
              }
            />
            <div className="my-employee">
              {data.profile.full_name} · {data.profile.employee_code}
              <small>{data.profile.job}</small>
            </div>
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
          <Directory tabs={tabs} page={page} data={data} />
        )}
        {['payroll', 'send'].includes(page) && (
          <Payroll
            canDirectory={allowed.includes('employees')}
            sending={page === 'send'}
            data={data}
            canSend={allowed.includes('send')}
            editable={
              page === 'send' ||
              user.permissions.includes('write') ||
              user.role === 'SUPER_ADMIN'
            }
          />
        )}
      </main>
    </>
  )
}

function Breadcrumbs({ page, person }) {
  const account = page === 'accounts'
  return (
    <nav className="crumbs" aria-label="Jejak navigasi">
      <ol>
        <li>
          <Link href="/menu">Menu utama</Link>
        </li>
        <li>
          <Link href={'/' + page}>
            {account ? 'Daftar akun' : 'Daftar karyawan'}
          </Link>
        </li>
        <li aria-current="page">
          {account ? person.employee_code : person.code}
        </li>
      </ol>
    </nav>
  )
}

function PersonTabs({ page, person }) {
  const account = page === 'accounts'
  const employeeId = account ? person.employee_id : person.id
  const accountId = account ? person.id : person.account_id
  return (
    <nav className="subnav" aria-label="Detail pengguna">
      <Link
        href={'/employees/' + employeeId}
        aria-current={!account ? 'page' : undefined}
      >
        Karyawan
      </Link>
      {accountId ? (
        <Link
          href={'/accounts/' + accountId}
          aria-current={account ? 'page' : undefined}
        >
          Akun
        </Link>
      ) : (
        person.is_active && (
          <Link href={'/accounts?employee=' + employeeId}>Tambah akun</Link>
        )
      )}
    </nav>
  )
}
