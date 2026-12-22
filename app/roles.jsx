import { useState, useRef, useEffect } from 'react'
import { Head, Form, Input, post } from './controls'
import Icon from './icons'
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
  const scroll = useRef(null)
  const [edges, setEdges] = useState([false, false])
  function updateScroll() {
    const el = scroll.current
    setEdges([
      el.scrollLeft > 1,
      el.scrollWidth - el.clientWidth - el.scrollLeft > 1,
    ])
  }
  useEffect(() => {
    const observer = new ResizeObserver(updateScroll)
    observer.observe(scroll.current)
    observer.observe(scroll.current.firstElementChild)
    return () => observer.disconnect()
  }, [])
  function shift(direction) {
    scroll.current.scrollBy({
      left: direction * scroll.current.querySelector('td').offsetWidth,
    })
  }
  const changes = roles.filter(
    (r) =>
      draft[r.code] &&
      Object.keys(rights).some(
        (key) => draft[r.code].includes(key) !== r.permissions.includes(key),
      ),
  )
  const total = changes.reduce((sum, r) => sum + r.members, 0)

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
          <Icon name="plus" />
          <span>Tambah peran</span>
        </button>
      </Head>
      <div
        className="role-scroll"
        tabIndex={0}
        role="region"
        aria-label="Hak akses per peran"
        ref={scroll}
        onScroll={updateScroll}
      >
        <table className="permissions">
          <thead>
            <tr>
              <th scope="col">
                <div className="role-axis">
                  Hak akses
                  {edges.some(Boolean) && (
                    <span>
                      {[-1, 1].map((dir, index) => (
                        <button
                          key={dir}
                          aria-label={
                            index ? 'Peran berikutnya' : 'Peran sebelumnya'
                          }
                          disabled={!edges[index]}
                          onClick={() => shift(dir)}
                        >
                          {index ? '›' : '‹'}
                        </button>
                      ))}
                    </span>
                  )}
                </div>
              </th>
              {roles.map((r) => (
                <th key={r.code} scope="col">
                  <div className="role-name">
                    <span>{r.name}</span>
                    {r.code === 'SUPER_ADMIN' ? (
                      <Help />
                    ) : (
                      !r.assigned && (
                        <button
                          className="remove-role"
                          disabled={!!changes.length}
                          aria-label={'Hapus peran ' + r.name}
                          title="Hapus peran"
                          onClick={() => show(r)}
                        >
                          <svg
                            width="16"
                            height="16"
                            viewBox="0 0 24 24"
                            stroke="currentColor"
                            fill="none"
                            strokeWidth="1.7"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          >
                            <path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7" />
                          </svg>
                        </button>
                      )
                    )}
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {Object.entries(rows).map(([item, label]) => (
              <tr key={item}>
                <th scope="row">{label}</th>
                {roles.map((r) => (
                  <td key={r.code}>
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
      {!!changes.length && (
        <div className="role-save">
          <span>{changes.length} peran diubah</span>
          <button className="btn" onClick={() => setDraft({})}>
            <Icon name="x" />
            <span>Batal</span>
          </button>
          <button className="btn btn-primary" onClick={() => show('review')}>
            <Icon name="eye" />
            <span>Tinjau perubahan</span>
          </button>
        </div>
      )}
      {typeof dialog === 'object' ? (
        <Form
          title="Hapus peran?"
          close={() => show('')}
          submit="Hapus peran"
          onSave={() =>
            post('roles', {
              remove: { code: dialog.code, revision: dialog.revision },
            }).then(() => undefined)
          }
        >
          <p className="remove-message">
            Peran <strong>{dialog.name}</strong> akan dihapus permanen. Tindakan
            ini tidak dapat dibatalkan.
          </p>
        </Form>
      ) : (
        dialog && (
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
                <div className="change-list">
                  {changes.map((r) => (
                    <section key={r.code}>
                      <h3>{r.name}</h3>
                      {[true, false].map((add) => {
                        const keys = Object.keys(rights).filter(
                          (k) =>
                            draft[r.code].includes(k) === add &&
                            r.permissions.includes(k) !== add,
                        )
                        return keys.length ? (
                          <div
                            className={add ? 'grant' : 'revoke'}
                            key={String(add)}
                          >
                            <h4>{add ? 'Ditambahkan' : 'Dicabut'}</h4>
                            <ul>
                              {keys.map((k) => (
                                <li key={k}>
                                  <span aria-hidden="true">
                                    {add ? '+' : '−'}
                                  </span>
                                  {rights[k]}
                                </li>
                              ))}
                            </ul>
                          </div>
                        ) : null
                      })}
                    </section>
                  ))}
                </div>
                {total > 0 && (
                  <p className="impact">
                    Pengguna yang terdampak harus masuk kembali setelah
                    perubahan disimpan.
                  </p>
                )}
              </>
            )}
          </Form>
        )
      )}
    </>
  )
}

function Help() {
  const ref = useRef(null)
  function open(e) {
    const tip = ref.current
    const rect = e.currentTarget.getBoundingClientRect()
    tip.style.left =
      Math.max(10, Math.min(innerWidth - 310, rect.left - 140)) + 'px'
    tip.style.top = Math.min(innerHeight - 130, rect.bottom + 8) + 'px'
    if (!tip.matches(':popover-open')) tip.showPopover()
  }
  return (
    <>
      <button
        className="role-help"
        aria-label="Tentang hak akses"
        aria-describedby="help-rights"
        onMouseEnter={open}
        onMouseLeave={() => ref.current.hidePopover()}
        onFocus={open}
        onBlur={() => ref.current.hidePopover()}
        onClick={open}
      >
        ?
      </button>
      <div ref={ref} popover="auto" role="tooltip" id="help-rights">
        Hak akses Super Admin dilindungi. Penggajian, slip, dan pengaturan slip
        memerlukan izin lihat gaji.
      </div>
    </>
  )
}
