'use client'
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import Icon from './icons'

// A hands-on tutorial of the monthly routine. The person does each task on the
// real screen, and the matching save (`done`) moves on. Only a step that is
// there to be read has a Lanjut button.
const primary = '.head .btn-primary, .empty-state .btn-primary'
const tasks = [
  {
    title: 'Tambah jabatan',
    need: 'directory',
    done: 'position',
    at: 'positions',
    via: '.subnav a[href="/positions"]',
    go: 'Buka tab Jabatan.',
    goLabel: 'Buka Jabatan',
    open: primary,
    click: 'Klik Tambah jabatan.',
    dialog: 'dialog[data-guide=position]',
    inside: 'Isi nama jabatan, lalu klik Simpan.',
  },
  {
    title: 'Tambah karyawan',
    need: 'directory',
    done: 'employee',
    at: 'employees',
    via: '.subnav a[href="/employees"]',
    go: 'Buka tab Daftar karyawan.',
    goLabel: 'Buka Daftar karyawan',
    open: primary,
    click: 'Klik Tambah karyawan.',
    dialog: 'dialog[data-guide=employee]',
    inside: 'Isi tiap langkah, lalu klik Simpan dan isi gaji.',
  },
  {
    title: 'Isi gaji tetap',
    need: 'directory',
    done: 'salary',
    at: 'employees/detail?tab=gaji',
    via: '.subnav a[href$="tab=gaji"]',
    go: 'Buka tab Gaji.',
    goLabel: 'Buka tab Gaji',
    form: 'form[data-guide=salary]',
    inside: 'Isi gaji pokok dan tunjangan, lalu klik Simpan.',
  },
  {
    title: 'Lembur dan jasa layanan',
    need: 'write',
    done: 'adjust',
    // Points at the row of whoever step two added.
    person: true,
    at: 'payroll',
    via: 'header nav a[href="/payroll"]',
    go: 'Klik Penggajian.',
    goLabel: 'Buka slip gaji',
    open: '.tablewrap:has(tr.editable)',
    click: 'Klik baris karyawan.',
    dialog: 'dialog[data-guide=adjust]',
    inside: 'Isi angka bulan ini, lalu klik Simpan.',
    miss: 'Bulan ini sudah final. Angkanya diisi lagi bulan depan.',
  },
  {
    title: 'Finalisasi',
    need: 'write',
    done: 'finalize',
    at: 'payroll',
    via: 'header nav a[href="/payroll"]',
    go: 'Klik Penggajian.',
    goLabel: 'Buka slip gaji',
    open: '[data-tour=finalize]',
    click: 'Klik tombol finalisasi untuk memeriksa.',
    dialog: 'dialog[data-guide=final]',
    // Finalizing can't be undone, so looking is enough to move on.
    optional: true,
    inside:
      'Periksa isinya. Konfirmasi tidak dapat dibatalkan, jadi klik Lanjut jika belum siap.',
    miss: 'Bulan ini sudah final.',
  },
  {
    title: 'Slip gaji',
    need: 'payroll',
    unless: 'write',
    at: 'payroll',
    via: 'header nav a[href="/payroll"]',
    go: 'Klik Penggajian.',
    goLabel: 'Buka slip gaji',
    read: '.tablewrap',
    inside: 'Klik karyawan untuk melihat slipnya.',
  },
  {
    title: 'Rekap tahunan',
    need: 'payroll',
    at: 'payroll/recap',
    via: '.subnav a[href="/payroll/recap"]',
    go: 'Buka tab Rekap tahunan.',
    goLabel: 'Buka rekap',
    read: '.head',
    inside:
      'Setiap bulan yang final masuk ke total setahun di sini, dan bisa diekspor.',
  },
]

// Extra room around the hole as it closes in on something. Three rounds at most,
// which keeps the movement under five seconds.
const PULSE = 1400
function closing(elapsed, rounds) {
  if (
    elapsed > PULSE * rounds ||
    matchMedia('(prefers-reduced-motion: reduce)').matches
  )
    return 0
  const done = Math.min(1, (elapsed % PULSE) / (PULSE * 0.7))
  return 90 * (1 - done) ** 3
}

const shown = (selector) =>
  [...document.querySelectorAll(selector)].find(
    (element) => element.getClientRects().length,
  )
const closeDialog = () =>
  document
    .querySelector('main dialog[open] .dialog-actions button[type=button]')
    ?.click()

export default function Tour({ user, page, allowed }) {
  const router = useRouter()
  const [state, setState] = useState(null),
    [view, setView] = useState(null)
  const card = useRef(null),
    spot = useRef(null),
    blocks = useRef([]),
    looked = useRef(null),
    // The step whose highlight inside a dialog or form has been used up.
    quiet = useRef(null)
  const can = (permission) =>
    user.role === 'SUPER_ADMIN' || user.permissions.includes(permission)
  const mine = tasks.filter(
    (task) => can(task.need) && !(task.unless && can(task.unless)),
  )
  const stored = 'tour-state:' + user.id,
    seen = 'main-tour-3:' + user.id

  // Kept on the device, because saving a form reloads the page.
  function keep(next) {
    try {
      if (next) localStorage.setItem(stored, JSON.stringify(next))
      else localStorage.removeItem(stored)
    } catch {}
    looked.current = null
    setState(next)
    if (!next) setView(null)
  }
  const forward = (extra) =>
    keep(
      state.i + 1 < mine.length ? { ...state, ...extra, i: state.i + 1 } : null,
    )
  function begin() {
    try {
      localStorage.setItem(seen, '1')
    } catch {}
    quiet.current = null
    keep({ i: 0 })
  }
  const end = () => keep(null)
  const address = (task) =>
    task.at.startsWith('employees/detail')
      ? state.person
        ? `/employees/${state.person}?tab=gaji`
        : '/employees'
      : '/' + task.at

  // In a dialog or form the highlight is shown once: as soon as the person
  // starts on it, it gets out of the way.
  useEffect(() => {
    if (view?.mode !== 'hint') return
    // A dialog focuses its first field by itself, which must not count.
    card.current?.focus({ preventScroll: true })
    const start = (event) => {
      if (card.current?.contains(event.target)) return
      quiet.current = state.i
    }
    // Tabbing past the card goes on to what it was pointing at.
    const tab = (event) => {
      const last = [...(card.current?.querySelectorAll('button') || [])].at(-1)
      if (event.key !== 'Tab' || event.shiftKey || event.target !== last) return
      const next =
        view.target?.querySelector('input, textarea') ||
        view.host.querySelector('button, input')
      if (!next) return
      event.preventDefault()
      next.focus()
    }
    document.addEventListener('pointerdown', start, true)
    document.addEventListener('focusin', start)
    document.addEventListener('keydown', tab)
    return () => {
      document.removeEventListener('pointerdown', start, true)
      document.removeEventListener('focusin', start)
      document.removeEventListener('keydown', tab)
    }
  }, [view])

  useEffect(() => {
    if (state) return
    let timer
    try {
      const saved = JSON.parse(localStorage.getItem(stored))
      if (saved && mine[saved.i]) return setState(saved)
      // It opens by itself only on the page where a person lands.
      const home = allowed.includes('employees') ? 'employees' : 'payroll'
      if (page === home && mine.length && !localStorage.getItem(seen))
        timer = setTimeout(begin, 500)
    } catch {}
    return () => clearTimeout(timer)
  }, [page])

  useEffect(() => {
    const replay = () => {
      begin()
      if (mine[0]?.at !== page && page !== 'employees')
        router.push(allowed.includes('employees') ? '/employees' : '/payroll')
    }
    const done = ({ detail }) => {
      if (state && mine[state.i].done === detail.action)
        forward(
          detail.action === 'employee' ? { person: detail.result.id } : {},
        )
    }
    const escape = (event) => {
      if (event.key === 'Escape' && !document.querySelector('dialog[open]'))
        keep(null)
    }
    window.addEventListener('tour:start', replay)
    window.addEventListener('app:done', done)
    window.addEventListener('keydown', escape)
    return () => {
      window.removeEventListener('tour:start', replay)
      window.removeEventListener('app:done', done)
      window.removeEventListener('keydown', escape)
    }
  })

  // Looks at the screen every frame and points at whatever comes next.
  useEffect(() => {
    if (!state) return
    const task = mine[state.i]
    let frame,
      last = {},
      scrolled,
      since
    function decide() {
      if (page !== task.at) {
        const link = shown(task.via)
        return link
          ? { mode: 'spot', target: link, text: task.go }
          : {
              mode: 'float',
              text: 'Tugas ini ada di halaman lain.',
              button: 'go',
            }
      }
      const hint = (host, target, button) =>
        quiet.current === state.i
          ? { mode: 'quiet' }
          : { mode: 'hint', host, target, button, text: task.inside }
      const field = (box) =>
        box
          .querySelector('input:not([type=hidden], [type=checkbox]), textarea')
          ?.closest('.field')
      if (task.dialog) {
        const box = shown(task.dialog)
        if (box) {
          looked.current = state.i
          // A dialog to check gets a Lanjut; one to fill points at its field.
          return task.optional
            ? hint(
                box,
                box.querySelector('.warning') || box.querySelector('.cards'),
                'next',
              )
            : hint(box, field(box))
        }
        // A dialog only meant to be read has been closed.
        if (task.optional && looked.current === state.i) return forward()
        let opener
        if (task.person && state.person) {
          opener = shown(`tr.editable[data-employee="${state.person}"]`)
          // Their row may be on a later page of the list.
          if (!opener)
            window.dispatchEvent(
              new CustomEvent('tour:find', { detail: state.person }),
            )
        }
        opener ||= shown(task.open)
        if (opener) return { mode: 'spot', target: opener, text: task.click }
        return { mode: 'float', text: task.miss || task.go, button: 'next' }
      }
      if (task.form) {
        const form = shown(task.form)
        return form && hint(document.body, field(form))
      }
      const target = shown(task.read)
      return {
        mode: target ? 'spot' : 'float',
        target,
        text: task.inside,
        button: 'next',
      }
    }
    function place(target, extra) {
      const at = target.getBoundingClientRect()
      const around = (room) => ({
        top: Math.max(0, at.top - room),
        bottom: Math.min(innerHeight, at.bottom + room),
        left: Math.max(0, at.left - room),
        right: Math.min(innerWidth, at.right + room),
      })
      const css = ({ top, bottom, left, right }) =>
        `left:${left}px;top:${top}px;width:${Math.max(0, right - left)}px;height:${Math.max(0, bottom - top)}px`
      // Only the picture moves; clicks stay limited to the target throughout.
      const { top, bottom, left, right } = around(6)
      const blocked = [
        { left: 0, top: 0, right: innerWidth, bottom: top },
        { left: 0, top: bottom, right: innerWidth, bottom: innerHeight },
        { left: 0, top, right: left, bottom },
        { left: right, top, right: innerWidth, bottom },
      ]
      blocked.forEach((area, i) => {
        if (blocks.current[i]) blocks.current[i].style.cssText = css(area)
      })
      if (spot.current) spot.current.style.cssText = css(around(6 + extra))
      const box = card.current
      if (!box) return
      const height = box.offsetHeight,
        width = box.offsetWidth
      // Beside a field, sit above it so the next fields stay in view.
      const above = top - height - 14,
        below = bottom + 14
      let y = last.mode === 'hint' ? above : below
      if (y < 12 || y + height > innerHeight - 12)
        y = y === above ? below : above
      if (y < 12 || y + height > innerHeight - 12) y = innerHeight - height - 12
      const x = Math.max(12, Math.min(left, innerWidth - width - 12))
      box.style.left = x + 'px'
      box.style.top = y + 'px'
    }
    function tick() {
      const next = decide()
      // Nothing to point at while a page is still arriving.
      if (next) {
        const changed = ['mode', 'text', 'button', 'host', 'target'].some(
          (name) => next[name] !== last[name],
        )
        if (changed) {
          last = next
          since = performance.now()
          setView(next)
        }
        if (next.target) {
          if (scrolled !== next.target) {
            scrolled = next.target
            const tall = next.target.offsetHeight > innerHeight / 2
            next.target.scrollIntoView({ block: tall ? 'start' : 'center' })
          }
          // Three rounds on something to click, one on a field, none on
          // something that is only read.
          const rounds = next.mode === 'hint' ? 1 : next.button ? 0 : 3
          place(next.target, closing(performance.now() - since, rounds))
        }
      }
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [state, page])

  if (!state || !view || view.mode === 'quiet') return null
  const task = mine[state.i],
    final = state.i === mine.length - 1
  const content = (
    <>
      <div aria-live="polite">
        <h2>{task.title}</h2>
        <p>{view.text}</p>
      </div>
      <div className="tour-foot">
        <span>
          {state.i + 1}/{mine.length}
        </span>
        {!(final && view.button === 'next') && (
          <button type="button" className="btn btn-sm btn-link" onClick={end}>
            Lewati
          </button>
        )}
        {view.button === 'go' && (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => router.push(address(task))}
          >
            <Icon name="next" />
            <span>{task.goLabel}</span>
          </button>
        )}
        {view.button === 'next' && (
          <button
            type="button"
            className="btn btn-sm btn-primary"
            onClick={() => {
              if (task.dialog) closeDialog()
              forward()
            }}
          >
            <Icon name={final ? 'check' : 'next'} />
            <span>{final ? 'Selesai' : 'Lanjut'}</span>
          </button>
        )}
      </div>
    </>
  )
  const beside = view.mode === 'spot' || view.mode === 'hint'
  const bubble = (
    <div
      className={'tour tour-' + (beside ? 'card' : 'float')}
      ref={beside ? card : undefined}
      tabIndex={-1}
      role="dialog"
      aria-label={task.title}
    >
      {content}
    </div>
  )
  // A highlight that blocks nothing. As a popover it can sit over an open
  // dialog while still belonging to it, so it stays usable.
  if (view.mode === 'hint') {
    if (!view.host.isConnected) return null
    return createPortal(
      <div
        className="tour-layer"
        popover="manual"
        ref={(element) => {
          if (element?.isConnected && !element.matches(':popover-open'))
            element.showPopover?.()
        }}
      >
        <div className="tour-spot" ref={spot} />
        {bubble}
      </div>,
      view.host,
    )
  }
  return createPortal(
    <>
      {view.mode === 'spot' && view.target && (
        // Blocks everything but the thing to click.
        <>
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="tour-block"
              ref={(element) => {
                blocks.current[i] = element
              }}
            />
          ))}
          <div className="tour-spot" ref={spot} />
        </>
      )}
      {bubble}
    </>,
    document.body,
  )
}
