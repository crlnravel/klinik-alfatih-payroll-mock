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
import Icon from './icons'
import Tour from './tour'
import Directory from './directory'
import Payroll from './payroll'
import History from './history'
import Recap from './recap'
import MailPreview from './mail-preview'
import Roles from './roles'
import { rights } from '../lib/permissions.mjs'

import { InfoGroup, Actions } from './controls'
import Header, { Subnav } from './navigation'

const eventLabels = {
  LOGIN: 'Masuk',
  ROLE_CREATE: 'Peran dibuat',
  ROLE_DELETE: 'Peran dihapus',
  ROLE_UPDATE: 'Hak akses diubah',
  LOGOUT: 'Keluar',
  CREATE: 'Akun dibuat',
  UPDATE: 'Akun diubah',
  DELETE: 'Akun dihapus',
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
        headers={['Waktu (WIB)', 'Aktivitas', 'Terkait', 'Oleh']}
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
                <Icon name="x" />
                <span>Hapus filter</span>
              </button>
            </Empty>
          ) : (
            <Empty title="Belum ada aktivitas">
              <Link className="btn btn-primary" href="/accounts">
                <Icon name="next" />
                <span>Lihat akun</span>
              </Link>
            </Empty>
          )
        }
        render={(e) => (
          <tr key={e.id}>
            <td>{e.time}</td>
            <td>{eventLabels[e.action] || e.action}</td>
            <td>{e.target}</td>
            <td>{e.actor}</td>
          </tr>
        )}
      />
    </>
  )
}
// Permissions of a role, one chip each.
function Rights({ roles, role }) {
  const list =
    role === 'SUPER_ADMIN'
      ? ['Semua akses']
      : roles.find((r) => r.code === role)?.permissions.map((k) => rights[k])
  if (!role) return null
  return (
    <ul className="rights">
      {(list?.length ? list : ['Hanya profil pribadi']).map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  )
}
function PasswordForm({ close }) {
  return (
    <Form
      title="Ganti kata sandi"
      submit="Simpan dan keluar"
      close={close}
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
  )
}
function AccountDetail({ data, canDirectory }) {
  const account = data.people[0]
  const [dialog, open] = useState(''),
    [role, setRole] = useState(account.role),
    [employee, setEmployee] = useState(account.employee_id)
  const roleNames = Object.fromEntries(data.roles.map((r) => [r.code, r.name]))
  const close = () => open('')
  const save = (change) =>
    post('accounts', {
      id: account.id,
      employee_id: account.employee_id,
      name: account.name,
      email: account.email,
      role: account.role,
      active: account.is_active,
      ...change,
    })
  const signOut = <p>Semua sesi akun ini akan berakhir.</p>
  return (
    <>
      <Head title={account.name} />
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
            Nama: canDirectory ? (
              <Link
                className="linked"
                href={'/employees/' + account.employee_id}
              >
                {account.full_name}
              </Link>
            ) : (
              account.full_name
            ),
            Kode: account.employee_code,
            Jabatan: account.job,
            'Status karyawan': account.employed ? 'Aktif' : 'Nonaktif',
          }}
        />
        <Actions
          items={[
            {
              title: 'Data akun',
              value: 'Karyawan, nama, dan email',
              button: 'Ubah',
              icon: 'pencil',
              run: () => open('identity'),
            },
            {
              title: 'Peran',
              value: roleNames[account.role],
              button: 'Ubah peran',
              icon: 'shield',
              run: () => open('role'),
            },
            {
              title: 'Kata sandi',
              button: 'Ganti kata sandi',
              icon: 'key',
              run: () => open('password'),
            },
            {
              title: 'Status akun',
              value: account.is_active ? 'Aktif' : 'Nonaktif',
              button: account.is_active ? 'Nonaktifkan' : 'Aktifkan',
              icon: account.is_active ? 'ban' : 'check',
              run: () => open('status'),
            },
            {
              title: 'Hapus akun',
              button: 'Hapus',
              icon: 'trash',
              danger: true,
              run: () => open('remove'),
            },
          ]}
        />
      </div>
      {dialog === 'identity' && (
        <Form
          title="Ubah data akun"
          submit="Simpan"
          close={close}
          onSave={async (f) => {
            await save(f)
          }}
        >
          <Pick
            name="employee_id"
            label="Karyawan"
            choices={Object.fromEntries(
              data.choices.map((e) => [
                e.id,
                `${e.full_name} (${e.employee_code})`,
              ]),
            )}
            value={employee}
            onChange={setEmployee}
          />
          <Input
            name="name"
            label="Nama tampilan"
            initial={account.name}
            maxLength={100}
          />
          <Input
            name="email"
            type="email"
            label="Email"
            initial={account.email}
          />
          {signOut}
        </Form>
      )}
      {dialog === 'role' && (
        <Form
          title="Ubah peran"
          submit="Simpan peran"
          disabled={role === account.role}
          close={() => {
            setRole(account.role)
            close()
          }}
          onSave={async () => {
            await save({ role })
          }}
        >
          <Pick
            label="Peran"
            value={role}
            choices={roleNames}
            onChange={setRole}
          />
          <Rights roles={data.roles} role={role} />
          {signOut}
        </Form>
      )}
      {dialog === 'password' && (
        <Form
          title="Ganti kata sandi"
          submit="Simpan"
          close={close}
          onSave={async (f) => {
            await save({ password: f.password })
          }}
        >
          <Input
            name="password"
            type="password"
            label="Kata sandi baru (minimal 12 karakter)"
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
          />
          {signOut}
        </Form>
      )}
      {dialog === 'status' && (
        <Form
          title={
            (account.is_active ? 'Nonaktifkan ' : 'Aktifkan ') +
            account.name +
            '?'
          }
          submit={account.is_active ? 'Nonaktifkan' : 'Aktifkan'}
          close={close}
          onSave={async () => {
            await save({ active: !account.is_active })
          }}
        >
          <p>
            {account.is_active
              ? 'Akun ini tidak bisa masuk sampai diaktifkan lagi.'
              : 'Akun ini bisa masuk kembali.'}
          </p>
        </Form>
      )}
      {dialog === 'remove' && (
        <Form
          title={'Hapus akun ' + account.name + '?'}
          submit="Hapus akun"
          close={close}
          onSave={async () => {
            await post('account-delete', { id: account.id })
            return '/accounts'
          }}
        >
          <p className="remove-message">
            Akun ini tidak bisa masuk lagi. Data karyawan tetap tersimpan.
          </p>
        </Form>
      )}
    </>
  )
}
function Accounts({ user, data }) {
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
  const options = Object.fromEntries(
    data.choices.map((e) => [e.id, `${e.full_name} (${e.employee_code})`]),
  )
  return (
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
          <Icon name="plus" />
          <span>Tambah akun</span>
        </button>
      </Head>
      <div className="toolbar">
        <Search value={term} set={search} placeholder="Cari nama atau email" />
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
              <Icon name="x" />
              <span>Hapus filter</span>
            </button>
          </Empty>
        }
        headers={['Nama', 'Peran', 'Status', '']}
        render={(p) => {
          // Your own row leads to your profile.
          const mine = p.id === user.id
          const href = mine ? '/settings' : '/accounts/' + p.id
          return (
            <tr
              key={p.id}
              className={'person-row' + (mine ? ' mine' : '')}
              onClick={(e) => {
                if (!e.target.closest('a,button,input')) router.push(href)
              }}
            >
              <td>
                <Link className="account-name" href={href}>
                  {p.name}
                </Link>
                {mine && <span className="you">Anda</span>}
                <small>{p.email}</small>
              </td>
              <td>{roleNames[p.role]}</td>
              <td>
                <span className={'badge ' + (p.is_active ? 'b-success' : '')}>
                  {p.is_active ? 'Aktif' : 'Nonaktif'}
                </span>
              </td>
              <td className="num">
                <Link
                  className="btn btn-sm"
                  aria-label={'Detail ' + p.name}
                  href={href}
                >
                  <Icon name="eye" />
                  <span>Detail</span>
                </Link>
              </td>
            </tr>
          )
        }}
      />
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
          title="Tambah akun"
          close={() =>
            chosen ? location.assign('/employees/' + chosen.id) : edit(null)
          }
          submit="Simpan"
          onSave={async (f) => {
            await post('accounts', { ...f, active: !!f.active })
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
            key={editing.employee_id}
            name="name"
            label="Nama tampilan"
            initial={
              data.choices.find((e) => e.id === editing.employee_id)?.full_name
            }
            maxLength={100}
          />
          <Input name="email" type="email" label="Email" />
          <Pick
            label="Peran"
            name="role"
            value={editing.role}
            choices={roleNames}
            onChange={(role) => edit({ ...editing, role })}
          />
          <Rights roles={data.roles} role={editing.role} />
          <Input
            name="password"
            type="password"
            minLength={12}
            maxLength={128}
            autoComplete="new-password"
            label="Kata sandi (minimal 12 karakter)"
          />
          <label className="check">
            <input
              type="checkbox"
              name="active"
              defaultChecked={editing.is_active}
            />
            Akun aktif
          </label>
        </Form>
      )}
    </>
  )
}
// Display choices kept on this device and applied before the page paints.
function Accessibility() {
  const [on, set] = useState({})
  useEffect(() => {
    const root = document.documentElement.dataset
    set({ text: !!root.text, contrast: !!root.contrast })
  }, [])
  function toggle(key, value) {
    const root = document.documentElement.dataset
    if (value) root[key] = 'on'
    else delete root[key]
    set({ ...on, [key]: value })
    try {
      localStorage.setItem('display', JSON.stringify({ ...root }))
    } catch {}
  }
  return (
    <section className="info-group switches">
      <h2>Aksesibilitas</h2>
      <div>
        {[
          ['text', 'Teks lebih besar'],
          ['contrast', 'Kontras tinggi'],
        ].map(([key, label]) => (
          <label key={key}>
            {label}
            <input
              type="checkbox"
              role="switch"
              checked={!!on[key]}
              onChange={(e) => toggle(key, e.target.checked)}
            />
          </label>
        ))}
      </div>
    </section>
  )
}
function Profile({ user, data, canDirectory }) {
  const [changing, change] = useState(false)
  const me = data.profile
  return (
    <>
      <Head title="Profil saya" />
      <div className="person-groups">
        <InfoGroup
          title="Akses akun"
          fields={{
            Nama: user.name,
            'Email masuk': user.email,
            Peran: user.role_name,
          }}
        />
        <InfoGroup
          title="Karyawan terhubung"
          fields={{
            Nama: canDirectory ? (
              <Link className="linked" href={'/employees/' + me.id}>
                {me.full_name}
              </Link>
            ) : (
              me.full_name
            ),
            Kode: me.employee_code,
            Jabatan: me.job,
          }}
        />
        <Accessibility />
        <Actions
          items={[
            {
              title: 'Kata sandi',
              button: 'Ganti kata sandi',
              icon: 'key',
              run: () => change(true),
            },
          ]}
        />
      </div>
      {changing && <PasswordForm close={() => change(false)} />}
    </>
  )
}
function SlipSettings({ data }) {
  const [message, set] = useState(''),
    [draft, preview] = useState(null)
  const fields = {
    clinic_name: 'Nama klinik',
    slip_signer_title: 'Jabatan penandatangan',
    slip_signer_name: 'Nama penandatangan',
    email_subject: 'Subjek email',
  }
  const person = data.sample || {
    name: 'Nama karyawan',
    email: 'karyawan@klinik',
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
        <button
          type="button"
          className="btn"
          data-tour="preview"
          aria-pressed={!!draft}
          onClick={(e) =>
            preview(
              draft
                ? null
                : Object.fromEntries(new FormData(e.currentTarget.form)),
            )
          }
        >
          <Icon name={draft ? 'back' : 'eye'} />
          <span>{draft ? 'Kembali ke formulir' : 'Pratinjau'}</span>
        </button>
        <button className="btn btn-primary">
          <Icon name="check" />
          <span>Simpan</span>
        </button>
      </Head>
      {message && <p role="status">{message}</p>}
      {draft && (
        <MailPreview
          settings={draft}
          components={data.components}
          person={person}
          period={data.today}
        />
      )}
      <div className="slip-fields" hidden={!!draft}>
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
        <small>{'Variabel email: {{nama}}, {{bulan}}, {{tahun}}'}</small>
      </div>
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
  const can = (key) =>
    user.role === 'SUPER_ADMIN' || user.permissions.includes(key)
  return (
    <>
      <a className="skip" href="#konten">
        Lewati ke konten
      </a>
      <Header page={page} user={user} allowed={allowed} />
      <Tour
        user={user}
        allowed={allowed}
        page={
          data.detail
            ? page + '/detail' + (data.tab === 'gaji' ? '?tab=gaji' : '')
            : page
        }
      />
      <main
        id="konten"
        tabIndex={-1}
        key={[page, data.detail, data.tab, data.selected?.key].join()}
        className={
          'main workspace ' + (page === 'accounts/activity' ? 'activity' : page)
        }
      >
        {data.detail && <Breadcrumbs page={page} person={data.people[0]} />}
        {!data.detail && <Subnav page={page} allowed={allowed} />}
        {page === 'accounts/roles' && <Roles roles={data.roles} />}
        {page === 'accounts/activity' && <Activity data={data} />}
        {page === 'accounts' &&
          (data.detail ? (
            <AccountDetail
              data={data}
              canDirectory={allowed.includes('employees')}
            />
          ) : (
            <Accounts user={user} data={data} />
          ))}
        {page === 'payroll/settings' && <SlipSettings data={data} />}
        {page === 'payroll/history' && <History data={data} />}
        {page === 'payroll/recap' && <Recap data={data} />}
        {page === 'settings' && (
          <Profile
            user={user}
            data={data}
            canDirectory={allowed.includes('employees')}
          />
        )}
        {['employees', 'positions'].includes(page) && (
          <Directory
            page={page}
            data={data}
            canAccounts={allowed.includes('accounts')}
          />
        )}
        {page === 'payroll' && (
          <Payroll
            data={data}
            canDirectory={allowed.includes('employees')}
            canWrite={can('write')}
            canSlips={can('slips')}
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
