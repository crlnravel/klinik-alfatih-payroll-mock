'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { parentPage } from '../lib/navigation.mjs'
import Icon from './icons'

// One tutorial of the monthly routine, from a new jabatan to the report. It
// walks into detail pages and dialogs by itself and never saves anything.
// A step lists [target, title, text] variants; the first one on screen wins.
// `open` is clicked first, to show the dialog the step talks about.
const step = (at, show, more) => ({ at, show, ...more })
const primary = '.head .btn-primary, .empty-state .btn-primary'
const DETAIL = 'employees/detail'
const GAJI = DETAIL + '?tab=gaji'
const slip = { open: 'tbody tr.editable', need: 'write' }
const main = [
  step('employees', [
    [
      '.subnav a[href="/positions"]',
      'Mulai dari jabatan',
      'Setiap karyawan punya satu jabatan.',
    ],
  ]),
  step('positions', [
    [primary, 'Tambah jabatan', 'Misalnya Dokter, Perawat, atau Kasir.'],
  ]),
  step('employees', [
    [primary, 'Tambah karyawan', 'Isi identitas, jabatan, dan rekeningnya.'],
  ]),
  step('employees', [
    [
      '.head .import-open',
      'Impor CSV',
      'Untuk banyak orang: unduh templat, isi, lalu unggah.',
    ],
  ]),
  step('employees', [
    [
      'tbody tr',
      'Buka karyawan',
      'Klik satu baris untuk melihat detailnya. Kita buka yang pertama.',
    ],
  ]),
  step(DETAIL, [
    ['.field:has([name=email])', 'Email', 'Slip gaji dikirim ke alamat ini.'],
  ]),
  step(DETAIL, [
    ['fieldset:has([name=number])', 'Rekening', 'Tujuan transfer gaji.'],
  ]),
  step(DETAIL, [
    [
      '.subnav a[href$="tab=gaji"]',
      'Tab Gaji',
      'Gaji tetap tiap karyawan diisi di tab ini.',
    ],
  ]),
  step(GAJI, [
    [
      '.employee-fields fieldset:nth-of-type(1)',
      'Pendapatan tetap',
      'Gaji pokok dan tunjangan yang sama setiap bulan.',
    ],
  ]),
  step(GAJI, [
    [
      '.employee-fields fieldset:nth-of-type(2)',
      'Potongan tetap',
      'Potongan rutin, misalnya BPJS.',
    ],
  ]),
  step(GAJI, [[primary, 'Simpan', 'Angka baru dipakai setelah disimpan.']]),
  step('payroll/settings', [
    [
      '.field:has([name=email_body])',
      'Email slip',
      'Pengantar yang diterima karyawan. Nama dan bulan terisi otomatis.',
    ],
  ]),
  step('payroll', [
    [
      '.period-context',
      'Slip gaji',
      'Tiap bulan disiapkan otomatis dari data karyawan.',
    ],
  ]),
  step(
    'payroll',
    [
      [
        'dialog[open] .grid2',
        'Lembur dan jasa layanan',
        'Diisi per karyawan, hanya untuk bulan ini.',
      ],
      ['tbody tr', 'Slip karyawan', 'Klik karyawan untuk melihat slipnya.'],
      ['.empty-state', 'Slip karyawan', 'Slip karyawan aktif tampil di sini.'],
    ],
    slip,
  ),
  step(
    'payroll',
    [
      [
        'dialog[open] .mail-preview',
        'Pratinjau slip',
        'Email dan slip mengikuti angka yang diisi.',
      ],
    ],
    slip,
  ),
  step(
    'payroll',
    [
      [
        '[data-tour=finalize]',
        'Finalisasi',
        'Setelah semua angka benar, kunci gaji bulan ini.',
      ],
      [
        '[data-tour=send-all]',
        'Kirim slip',
        'Kirim slip yang belum terkirim lewat email.',
      ],
      ['.period-context', 'Finalisasi', 'Finalisasi mengunci gaji bulan itu.'],
    ],
    { need: 'write' },
  ),
  step(
    'payroll',
    [
      [
        'dialog[open] .warning',
        'Belum lengkap',
        'Isi gaji nama-nama ini sebelum finalisasi.',
      ],
      [
        'dialog[open] .dialog-actions',
        'Konfirmasi',
        'Setelah final, angkanya tidak dapat diubah.',
      ],
    ],
    { open: '[data-tour=finalize]', need: 'write' },
  ),
  step('payroll/history', [
    [
      '.head .btn-primary',
      'Riwayat',
      'Ringkasan bulan yang sudah final, bisa diekspor.',
    ],
    ['.empty-state', 'Riwayat', 'Bulan yang sudah final tampil di sini.'],
  ]),
  step('payroll/recap', [
    [
      '.head h1',
      'Rekap tahunan',
      'Total gaji setahun per karyawan, bisa diekspor.',
    ],
  ]),
]

// Only the page itself; the tour's own buttons must never be a target.
const find = (selector) =>
  document.querySelector(
    selector
      .split(',')
      .map((part) => 'main ' + part.trim())
      .join(','),
  )
const visible = (selector) => !!find(selector)?.getClientRects().length

// Kept outside React so the tour survives moving to the next page.
let running = null

export default function Tour({ user, page, allowed }) {
  const router = useRouter()
  const [current, setCurrent] = useState(null)
  const layer = useRef(null),
    spot = useRef(null),
    card = useRef(null)

  // Closes the dialog an earlier step opened, without saving it.
  function shut() {
    running.opened = null
    document
      .querySelector('main dialog[open] .dialog-actions button[type=button]')
      ?.click()
  }
  function end() {
    if (running) {
      clearTimeout(running.timer)
      if (running.opened) shut()
    }
    running = null
    setCurrent(null)
  }
  function show() {
    const run = running
    const { steps, index } = run
    const item = steps[index]
    let wait = 0
    if (run.opened && run.opened !== item.open) {
      shut()
      wait = 150
    }
    if (item.open && !run.opened && find(item.open)) {
      find(item.open).click()
      run.opened = item.open
      wait = 150
    }
    // A dialog needs a moment to appear or go.
    clearTimeout(run.timer)
    run.timer = setTimeout(() => {
      if (running !== run) return
      const variant = item.show.find(([target]) => visible(target))
      if (!variant) return advance()
      const [target, title, text] = variant
      setCurrent({ target, title, text, index, total: steps.length })
    }, wait)
  }
  function advance() {
    running.index++
    const following = running.steps[running.index]
    if (!following) return end()
    if (following.at === page) return show()
    const detail = following.at.startsWith(DETAIL)
    if (detail) {
      running.person ??= find('tbody tr a.account-name')?.getAttribute('href')
      if (!running.person) return advance()
    }
    if (running.opened) shut()
    setCurrent((value) => value && { ...value, moving: true })
    router.push(
      detail
        ? running.person + following.at.slice(DETAIL.length)
        : '/' + following.at,
    )
  }

  useEffect(() => {
    const key = `main-tour-2:${user.id}`
    function start(replay) {
      const steps = main.filter(
        (item) =>
          allowed.includes(item.at.split(/[?]|\/detail/)[0]) &&
          (!item.need ||
            user.role === 'SUPER_ADMIN' ||
            user.permissions.includes(item.need)),
      )
      const first = steps[0]?.at
      // It opens by itself only where the routine begins.
      if (!first || (!replay && page !== first)) return
      if (document.querySelector('dialog[open]')) return
      try {
        if (!replay && localStorage.getItem(key)) return
        // Marked on show, so leaving the page never brings it back.
        localStorage.setItem(key, '1')
      } catch {
        if (!replay) return
      }
      running = { steps, index: 0 }
      if (page === first) show()
      else router.push('/' + first)
    }
    let timer
    if (running?.steps[running.index]?.at === page) show()
    else {
      end()
      timer = setTimeout(() => start(false), 500)
    }
    const replay = () => start(true)
    window.addEventListener('tour:start', replay)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('tour:start', replay)
    }
  }, [page])

  useEffect(() => {
    if (!current) return
    // Reopened each step, to stay above a dialog the step itself opened.
    if (layer.current.open) layer.current.close()
    layer.current.showModal()
    const target = find(current.target)
    if (!target) return
    const tall = target.offsetHeight > innerHeight / 2
    target.scrollIntoView({ block: tall ? 'start' : 'center' })
    // The card takes focus, so no button looks pre-selected.
    card.current.focus({ preventScroll: true })
    let frame, placed
    // Followed every frame: page entrances and scrolling move the target.
    function place() {
      // A last frame can fire after the tour closed and before cleanup.
      if (!card.current || !spot.current) return
      const at = target.getBoundingClientRect()
      const height = card.current.offsetHeight,
        width = card.current.offsetWidth
      const now = [at.x, at.y, at.width, at.height, height, innerHeight].join()
      if (now !== placed) {
        placed = now
        const top = Math.max(4, at.top - 6),
          bottom = Math.min(innerHeight - 4, at.bottom + 6),
          left = Math.max(4, at.left - 6),
          right = Math.min(innerWidth - 4, at.right + 6)
        spot.current.style.cssText = `top:${top}px;left:${left}px;width:${right - left}px;height:${bottom - top}px`
        let y = bottom + 14
        if (y + height > innerHeight - 12) y = top - height - 14
        if (y < 12) y = innerHeight - height - 12
        const x = Math.max(12, Math.min(left, innerWidth - width - 12))
        card.current.style.cssText = `top:${y}px;left:${x}px`
      }
      frame = requestAnimationFrame(place)
    }
    place()
    return () => cancelAnimationFrame(frame)
  }, [current])

  if (!current) return null
  const last = current.index === current.total - 1
  return (
    <dialog
      className="tour-layer"
      ref={layer}
      aria-labelledby="tour-title"
      aria-describedby="tour-text"
      onCancel={(e) => {
        e.preventDefault()
        end()
      }}
    >
      <div className="tour-spot" ref={spot} />
      <div className="tour" ref={card} tabIndex={-1}>
        <div aria-live="polite">
          <h2 id="tour-title">{current.title}</h2>
          <p id="tour-text">{current.text}</p>
        </div>
        <div className="tour-foot">
          <span>
            {current.index + 1}/{current.total}
          </span>
          {!last && (
            <button className="btn btn-sm btn-link" onClick={end}>
              Lewati
            </button>
          )}
          <button
            className="btn btn-sm btn-primary"
            disabled={current.moving}
            onClick={() => (last ? end() : advance())}
          >
            <Icon name={last ? 'check' : 'next'} />
            <span>{last ? 'Selesai' : 'Lanjut'}</span>
          </button>
        </div>
      </div>
    </dialog>
  )
}
