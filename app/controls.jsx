'use client'
import { useEffect, useId, useRef, useState } from 'react'

export const roleNames = {
  SUPER_ADMIN: 'Super Admin',
  ADMIN: 'Admin',
  VIEWER: 'Viewer',
}
export const statusNames = {
  PERMANENT: 'Tetap',
  TRAINEE: 'Trainee',
  PART_TIME: 'Paruh waktu',
  CONTRACT: 'Kontrak',
}
export const monthNames =
  'Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split(
    ' ',
  )
export const money = (value) => Number(value || 0).toLocaleString('id-ID')
export async function post(action, body = {}) {
  const response = await fetch('/api/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (response.status === 401 && action !== 'login') location.assign('/login')
  const result = await response.json()
  if (!response.ok) throw Error(result.error || 'Permintaan gagal.')
  return result
}
export function Pick({
  label,
  value,
  choices,
  onChange,
  name,
  compact = false,
}) {
  const [open, setOpen] = useState(false)
  const ref = useRef(null),
    id = useId()
  useEffect(() => {
    if (!open) return
    const close = (e) => {
      if (!ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    const selected =
      ref.current.querySelector('[aria-selected=true]') ||
      ref.current.querySelector('[role=option]')
    selected?.focus({ preventScroll: true })
    selected?.scrollIntoView({ block: 'nearest' })
    return () => document.removeEventListener('pointerdown', close)
  }, [open])
  function key(e) {
    const items = [...ref.current.querySelectorAll('[role=option]')]
    if (e.key === 'Escape' && open) {
      e.preventDefault()
      setOpen(false)
      ref.current.firstChild.focus()
    }
    if (e.key === 'Tab') setOpen(false)
    if (['ArrowDown', 'ArrowUp'].includes(e.key)) {
      e.preventDefault()
      if (!open) return setOpen(true)
      items[
        (items.indexOf(e.target) +
          (e.key === 'ArrowUp' ? -1 : 1) +
          items.length) %
          items.length
      ]?.focus()
    }
  }
  return (
    <div className="field">
      {!compact && <span>{label}</span>}
      <div className="picker" ref={ref} onKeyDown={key}>
        <button
          type="button"
          className="select"
          aria-label={label + ', ' + (choices[value] || 'Pilih')}
          aria-expanded={open}
          aria-controls={id}
          aria-haspopup="listbox"
          onClick={() => setOpen(!open)}
        >
          {choices[value] || 'Pilih'}
        </button>
        {name && <input type="hidden" name={name} value={value} />}
        {open && (
          <div className="options" role="listbox" id={id} aria-label={label}>
            {Object.entries(choices).map(([key, text]) => (
              <button
                type="button"
                key={key}
                role="option"
                tabIndex={-1}
                aria-selected={String(value) === key}
                onClick={() => {
                  onChange(key)
                  setOpen(false)
                  ref.current.firstChild.focus()
                }}
              >
                {text}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
export function Input({ label, name, initial = '', ...props }) {
  const [visible, setVisible] = useState(false)
  const id = useId()
  if (props.type === 'password')
    return (
      <div className="field">
        <label htmlFor={id}>{label}</label>
        <div className="secret-input">
          <input
            className="input"
            required
            name={name}
            {...props}
            id={id}
            type={visible ? 'text' : 'password'}
          />
          <button
            type="button"
            aria-label={
              visible ? 'Sembunyikan kata sandi' : 'Tampilkan kata sandi'
            }
            aria-pressed={visible}
            onClick={() => setVisible(!visible)}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.65"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
              <circle cx="12" cy="12" r="3" />
              {visible && <path d="M3 3l18 18" />}
            </svg>
          </button>
        </div>
      </div>
    )
  return (
    <label className="field">
      {label}
      <input
        className="input"
        name={name}
        defaultValue={initial ?? ''}
        required
        {...props}
      />
    </label>
  )
}
export function Copy({ value, label = 'Salin' }) {
  const [done, set] = useState(false)
  return (
    <button
      type="button"
      className="btn btn-sm"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value)
          set(true)
          setTimeout(() => set(false), 1800)
        } catch {
          window.prompt('Salin', value)
        }
      }}
    >
      {done ? 'Tersalin' : label}
    </button>
  )
}
export function Form({
  children,
  title,
  submit,
  close,
  onSave,
  disabled = false,
  hideSubmit = false,
}) {
  const dialog = useRef(null)
  const [error, setError] = useState(''),
    [busy, setBusy] = useState(false)
  useEffect(() => {
    dialog.current?.showModal()
  }, [])
  async function save(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const fields = Object.fromEntries(new FormData(e.currentTarget))
      const next = await onSave(fields)
      if (next) location.assign(next)
      else location.reload()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  const content = (
    <form onSubmit={save} className="editor" aria-busy={busy}>
      {title && <h2>{title}</h2>}
      {children}
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {!hideSubmit && (
        <div className="dialog-actions">
          {close && (
            <button className="btn" type="button" onClick={close}>
              Batal
            </button>
          )}
          <button className="btn btn-primary" disabled={disabled || busy}>
            {busy ? 'Memproses…' : submit}
          </button>
        </div>
      )}
    </form>
  )
  return close ? (
    <dialog ref={dialog} onCancel={close}>
      {content}
    </dialog>
  ) : (
    content
  )
}
export function Head({ title, children, context }) {
  return (
    <div className={context ? 'head period-head' : 'head'}>
      <div>
        <h1>{title}</h1>
        {context}
      </div>
      <div className="actions">{children}</div>
    </div>
  )
}
export function List({ items, headers, render, unit, pagination }) {
  const [page, setPage] = useState(1)
  const total = pagination?.total ?? items.length
  const pages = Math.ceil(total / 10)
  const current = pagination?.current ?? (Math.min(pages, page) || 1)
  const start = (current - 1) * 10
  const ref = useRef(null)
  function go(n) {
    if (pagination) return pagination.go(n)
    setPage(n)
    ref.current.scrollIntoView({ block: 'start' })
  }
  if (!items.length) return <p className="empty">Tidak ada data</p>
  return (
    <>
      <div className="tablewrap" ref={ref}>
        <table>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(pagination ? items : items.slice(start, start + 10)).map(render)}
          </tbody>
        </table>
      </div>
      <div className="pager">
        <span>
          {start + 1}–{Math.min(total, start + 10)} dari {total} {unit}
        </span>
        {pages > 1 && (
          <div className="pages">
            <button disabled={current === 1} onClick={() => go(current - 1)}>
              Sebelumnya
            </button>
            {[...new Set([1, current - 1, current, current + 1, pages])]
              .filter((n) => n >= 1 && n <= pages)
              .map((n) =>
                n === 1 || n === pages || Math.abs(n - current) <= 1 ? (
                  <button
                    key={n}
                    aria-current={current === n ? 'page' : undefined}
                    onClick={() => go(n)}
                  >
                    {n}
                  </button>
                ) : null,
              )}
            <button
              disabled={current === pages}
              onClick={() => go(current + 1)}
            >
              Berikutnya
            </button>
          </div>
        )}
      </div>
    </>
  )
}
export function Search({ value, set, placeholder = 'Cari' }) {
  return (
    <input
      type="search"
      aria-label={placeholder}
      className="input search"
      placeholder={placeholder}
      value={value}
      onChange={(e) => set(e.target.value)}
    />
  )
}
export function Amounts({ components, values }) {
  return (
    <div className="grid2">
      {components.map((c) => (
        <Input
          key={c.id}
          name={'component-' + c.id}
          label={c.name}
          initial={values?.[c.id] || 0}
          type="number"
          min="0"
          max="9999999999999"
        />
      ))}
    </div>
  )
}
export function amountsOf(fields) {
  return Object.fromEntries(
    Object.entries(fields)
      .filter(([k]) => k.startsWith('component-'))
      .map(([k, v]) => [k.slice(10), v]),
  )
}

export function InfoGroup({ title, fields }) {
  return (
    <section className="info-group">
      <h2>{title}</h2>
      <dl className="account-info">
        {Object.entries(fields).map(([key, value]) => (
          <div key={key}>
            <dt>{key}</dt>
            <dd>{value || '—'}</dd>
          </div>
        ))}
      </dl>
    </section>
  )
}
