'use client'
import { useEffect, useId, useRef, useState, useLayoutEffect } from 'react'
import Icon, { iconFor } from './icons'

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
  }).catch(() => {
    throw Error('Tidak dapat terhubung. Periksa internet lalu coba lagi.')
  })
  if (response.status === 401 && action !== 'login') location.assign('/login')
  // A proxy error page is not JSON.
  const result = await response.json().catch(() => null)
  if (!response.ok || !result)
    throw Error(
      result?.error || 'Server sedang bermasalah. Coba lagi sebentar lagi.',
    )
  // The tutorial moves on when the task it asked for is saved.
  window.dispatchEvent(
    new CustomEvent('app:done', { detail: { action, result } }),
  )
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
      aria-live="polite"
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
      <Icon name={done ? 'check' : 'copy'} />
      <span>{done ? 'Tersalin' : label}</span>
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
  guide,
  back,
}) {
  const dialog = useRef(null)
  const heading = useId()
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
      // false: nothing was saved yet, so stay here.
      if (next === false) setBusy(false)
      else if (next) location.assign(next)
      else location.reload()
    } catch (err) {
      setError(err.message)
      setBusy(false)
    }
  }
  const content = (
    <form
      onSubmit={save}
      className="editor"
      aria-busy={busy}
      data-guide={close ? undefined : guide}
    >
      {title && <h2 id={heading}>{title}</h2>}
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
              <Icon name="x" />
              <span>{submit ? 'Batal' : 'Tutup'}</span>
            </button>
          )}
          {back && (
            <button
              className="btn step-back"
              type="button"
              onClick={() => {
                setError('')
                back()
              }}
            >
              <Icon name="back" />
              <span>Kembali</span>
            </button>
          )}
          {submit && (
            <button className="btn btn-primary" disabled={disabled || busy}>
              <Icon name={iconFor(submit)} />
              <span>{busy ? 'Memproses…' : submit}</span>
            </button>
          )}
        </div>
      )}
    </form>
  )
  return close ? (
    <dialog
      ref={dialog}
      aria-labelledby={title ? heading : undefined}
      data-guide={guide}
      onCancel={close}
    >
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
export function List({ items, headers, render, unit, pagination, empty }) {
  const [page, setPage] = useState(1)
  const total = pagination?.total ?? items.length
  const pages = Math.ceil(total / 10)
  const current = pagination?.current ?? (Math.min(pages, page) || 1)
  const start = (current - 1) * 10
  const ref = useRef(null)
  // The tutorial asks for the page holding the person it points at.
  useEffect(() => {
    const show = ({ detail }) => {
      const at = items.findIndex(
        (item) => String(item.employee) === String(detail),
      )
      if (at >= 0) setPage(Math.floor(at / 10) + 1)
    }
    window.addEventListener('tour:find', show)
    return () => window.removeEventListener('tour:find', show)
  }, [items])
  function go(n) {
    if (pagination) return pagination.go(n)
    setPage(n)
    ref.current.scrollIntoView({ block: 'start' })
  }
  if (!items.length) return empty || <Empty title="Belum ada data" />
  return (
    <>
      <div className="tablewrap" ref={ref}>
        <table aria-label={'Daftar ' + unit}>
          <thead>
            <tr>
              {headers.map((h) => (
                <th key={h} scope="col">
                  {h || <span className="sr-only">Aksi</span>}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(pagination ? items : items.slice(start, start + 10)).map(render)}
          </tbody>
        </table>
      </div>
      <div className="pager">
        <span role="status">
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
    <div className="search-box">
      <svg
        aria-hidden="true"
        width="18"
        height="18"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="M16.5 16.5L21 21" />
      </svg>
      <input
        type="search"
        aria-label={placeholder}
        className="input search"
        placeholder={placeholder}
        value={value}
        onChange={(e) => set(e.target.value)}
      />
    </div>
  )
}
export function FilterMenu({ label, choices, value, onChange, dots }) {
  const [open, setOpen] = useState(false)
  const [right, setRight] = useState(false)
  const ref = useRef(null),
    id = useId()
  useEffect(() => {
    if (!open) return
    const close = (e) => {
      if (!ref.current.contains(e.target)) setOpen(false)
    }
    document.addEventListener('pointerdown', close)
    return () => document.removeEventListener('pointerdown', close)
  }, [open])
  function toggle() {
    // Open leftwards only when rightwards would overflow and leftwards fits.
    const box = ref.current.getBoundingClientRect()
    const width = document.documentElement.clientWidth
    setRight(box.left + 238 > width - 6 && box.right - 238 > 6)
    setOpen(!open)
  }
  return (
    <div
      className="filter-menu"
      ref={ref}
      onBlur={(e) => {
        if (e.relatedTarget && !ref.current.contains(e.relatedTarget))
          setOpen(false)
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.preventDefault()
          setOpen(false)
          ref.current.firstChild.focus()
        }
      }}
    >
      <button
        type="button"
        className="filter-trigger"
        aria-expanded={open}
        aria-controls={id}
        onClick={toggle}
      >
        {label}
        {!!value.length && <span className="filter-count">{value.length}</span>}
        <svg
          aria-hidden="true"
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M6 9l6 6 6-6" />
        </svg>
      </button>
      {open && (
        <div
          className={'filter-panel' + (right ? ' align-right' : '')}
          id={id}
          role="group"
          aria-label={label}
        >
          <div className="filter-options">
            {Object.entries(choices).map(([key, text]) => (
              <label key={key}>
                {dots?.[key] && (
                  <i aria-hidden="true" style={{ background: dots[key] }} />
                )}
                <span>{text}</span>
                <input
                  type="checkbox"
                  checked={value.includes(key)}
                  onChange={(e) =>
                    onChange(
                      e.target.checked
                        ? [...value, key]
                        : value.filter((item) => item !== key),
                    )
                  }
                />
              </label>
            ))}
            {!Object.keys(choices).length && <p>Belum ada pilihan</p>}
          </div>
          <button
            type="button"
            className="filter-clear"
            aria-disabled={!value.length}
            onClick={() => onChange([])}
          >
            Hapus pilihan
          </button>
        </div>
      )}
    </div>
  )
}
export function Empty({ title, children }) {
  return (
    <div className="empty-state">
      <svg
        aria-hidden="true"
        width="40"
        height="40"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.3"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M3 13l3-8h12l3 8v6H3zM3 13h5l1.5 3h5L16 13h5" />
      </svg>
      <p>{title}</p>
      {children}
    </div>
  )
}
// Rupiah typed as digits and shown with thousands separators. The form sends
// the plain digits; an empty box means nothing.
export function MoneyInput({
  label,
  name,
  initial,
  onValue,
  onCommit,
  hideLabel,
}) {
  const [digits, set] = useState(() => String(Number(initial) || ''))
  const input = useRef(null),
    caret = useRef(null)
  // Put the cursor back after the same digit it followed before formatting.
  useLayoutEffect(() => {
    if (caret.current === null) return
    const text = input.current.value
    let at = 0,
      seen = 0
    while (at < text.length && seen < caret.current)
      if (/\d/.test(text[at++])) seen++
    input.current.setSelectionRange(at, at)
    caret.current = null
  })
  function change(event) {
    const { value, selectionStart } = event.target
    let raw = value.replace(/\D/g, ''),
      before = value.slice(0, selectionStart).replace(/\D/g, '').length
    // Backspace over a separator removes the digit in front of it.
    if (
      raw === digits &&
      before &&
      event.nativeEvent.inputType === 'deleteContentBackward'
    ) {
      raw = raw.slice(0, before - 1) + raw.slice(before)
      before--
    }
    const zeros = raw.length - raw.replace(/^0+/, '').length
    const next = raw.slice(zeros, zeros + 13)
    caret.current = Math.max(0, before - zeros)
    set(next)
    onValue?.(next)
  }
  return (
    <label className="field">
      <span className={hideLabel ? 'money-label' : undefined}>{label}</span>
      <span className="money">
        <span aria-hidden="true">Rp</span>
        <input
          ref={input}
          className="input"
          data-field={name}
          inputMode="numeric"
          autoComplete="off"
          placeholder="0"
          value={digits ? Number(digits).toLocaleString('id-ID') : ''}
          onChange={change}
          onBlur={() => onCommit?.()}
          onKeyDown={(event) => {
            // Enter saves this box without submitting anything around it.
            if (event.key !== 'Enter' || !onCommit) return
            event.preventDefault()
            onCommit(true)
          }}
        />
      </span>
      <input type="hidden" name={name} value={digits || 0} />
    </label>
  )
}
export function Amounts({ components, values, onValue }) {
  return (
    <div className="grid2">
      {components.map((c) => (
        <MoneyInput
          key={c.id}
          name={'component-' + c.id}
          label={c.name}
          initial={values?.[c.id]}
          onValue={(value) => onValue?.(c.id, value)}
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

export function Cards({ items }) {
  return (
    <dl className="cards">
      {Object.entries(items).map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  )
}

// Everything that changes or removes a record, at the bottom of its page.
export function Actions({ items }) {
  const list = items.filter(Boolean)
  const id = useId()
  if (!list.length) return null
  return (
    <section className="info-group action-group">
      <h2>Aksi</h2>
      <ul>
        {list.map((item, index) => (
          <li key={item.title}>
            <div id={id + index}>
              {item.title}
              {item.value && <small>{item.value}</small>}
            </div>
            <button
              type="button"
              className={'btn btn-sm' + (item.danger ? ' btn-danger' : '')}
              aria-describedby={id + index}
              onClick={item.run}
            >
              <Icon name={item.icon} />
              <span>{item.button}</span>
            </button>
          </li>
        ))}
      </ul>
    </section>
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

// A panel from the right edge, for one record.
export function Drawer({ title, close, dismiss = true, children }) {
  const dialog = useRef(null)
  const heading = useId()
  useEffect(() => {
    dialog.current.showModal()
  }, [])
  return (
    <dialog
      ref={dialog}
      className="drawer"
      aria-labelledby={heading}
      onCancel={(event) => {
        // A dialog opened on top of this one closes by itself.
        if (event.target !== dialog.current) return
        event.preventDefault()
        close()
      }}
      onClick={(event) => {
        if (dismiss && event.target === dialog.current) close()
      }}
    >
      <div className="drawer-body">
        <div className="drawer-head">
          <h2 id={heading}>{title}</h2>
          <button
            type="button"
            className="btn"
            aria-label="Tutup"
            onClick={close}
          >
            <Icon name="x" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}
