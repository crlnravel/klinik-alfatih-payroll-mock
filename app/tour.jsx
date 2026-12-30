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
    inside: 'Isi datanya, lalu klik Simpan dan isi gaji.',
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

// Extra room around the hole: it closes in on what to click three times, then
// rests. That keeps the movement under five seconds.
const PULSE = 1400
function closing(elapsed) {
  if (
    elapsed > PULSE * 3 ||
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
    looked = useRef(null)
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
    keep({ i: 0 })
  }
  function end() {
    if (view?.mode === 'dialog') closeDialog()
    keep(null)
  }
  const address = (task) =>
    task.at.startsWith('employees/detail')
      ? state.person
        ? `/employees/${state.person}?tab=gaji`
        : '/employees'
      : '/' + task.at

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
      if (task.dialog) {
        const box = shown(task.dialog)
        if (box) {
          looked.current = state.i
          return {
            mode: 'dialog',
            slot: box.querySelector('.tour-slot'),
            text: task.inside,
            button: task.optional && 'next',
          }
        }
        // A dialog only meant to be read has been closed.
        if (task.optional && looked.current === state.i) return forward()
        const opener = shown(task.open)
        if (opener) return { mode: 'spot', target: opener, text: task.click }
        return { mode: 'float', text: task.miss || task.go, button: 'next' }
      }
      if (task.form) {
        const form = shown(task.form)
        return (
          form && {
            mode: 'form',
            target: form,
            slot: form.querySelector('.tour-slot'),
            text: task.inside,
          }
        )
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
      let y = bottom + 14
      if (y + height > innerHeight - 12) y = top - height - 14
      if (y < 12) y = innerHeight - height - 12
      const x = Math.max(12, Math.min(left, innerWidth - width - 12))
      box.style.left = x + 'px'
      box.style.top = y + 'px'
    }
    function tick() {
      const next = decide()
      // Nothing to point at while a page is still arriving.
      if (next) {
        const changed = ['mode', 'text', 'button', 'slot', 'target'].some(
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
          // A card with its own button is for reading, so the hole stays put.
          const act = next.mode === 'spot' && !next.button
          place(next.target, act ? closing(performance.now() - since) : 0)
        }
      }
      frame = requestAnimationFrame(tick)
    }
    tick()
    return () => cancelAnimationFrame(frame)
  }, [state, page])

  if (!state || !view) return null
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
              if (view.mode === 'dialog') closeDialog()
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
  // Blocks everything but the thing to use; it stays clickable and typeable.
  const shade = view.target && (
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
  )
  // Inside a dialog or form the hint sits in the form, clear of its fields.
  if (view.mode === 'dialog' || view.mode === 'form')
    return (
      <>
        {view.mode === 'form' && createPortal(shade, document.body)}
        {view.slot &&
          createPortal(<div className="tour">{content}</div>, view.slot)}
      </>
    )
  return createPortal(
    <>
      {view.mode === 'spot' && shade}
      <div
        className={'tour tour-' + (view.mode === 'spot' ? 'card' : 'float')}
        ref={view.mode === 'spot' ? card : undefined}
        role="dialog"
        aria-label={task.title}
      >
        {content}
      </div>
    </>,
    document.body,
  )
}
