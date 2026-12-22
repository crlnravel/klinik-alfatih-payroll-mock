'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { parentPage } from '../lib/navigation.mjs'
import Icon from './icons'

// One tour of the monthly routine, from adding a person to reading the report.
// A step lists [target, title, text] variants; the first one on screen wins.
const step = (page, need, show) => ({ page, need, show })
const main = [
  step('employees', 'write', [
    [
      '.head .btn-primary, .empty-state .btn-primary',
      'Tambah karyawan',
      'Mulai di sini: isi identitas, jabatan, dan rekening.',
    ],
  ]),
  step('employees', null, [
    ['tbody tr', 'Gaji tetap', 'Klik karyawan, lalu isi tab Gaji.'],
    [
      '.empty-state',
      'Gaji tetap',
      'Setelah karyawan ditambahkan, isi gajinya di tab Gaji.',
    ],
  ]),
  step('payroll', null, [
    [
      'tbody tr.editable',
      'Lembur dan jasa layanan',
      'Klik karyawan untuk mengisi angka bulan ini.',
    ],
    ['tbody tr', 'Slip gaji', 'Klik karyawan untuk melihat slipnya.'],
    ['.empty-state', 'Slip gaji', 'Slip tiap karyawan aktif tampil di sini.'],
  ]),
  step('payroll', 'write', [
    [
      '[data-tour=finalize]',
      'Finalisasi',
      'Periksa pratinjaunya, lalu kunci gaji bulan ini.',
    ],
    [
      '[data-tour=send-all]',
      'Kirim slip',
      'Kirim slip yang belum terkirim lewat email.',
    ],
    [
      '.period-context',
      'Finalisasi',
      'Setelah angkanya benar, finalisasi mengunci gaji bulan itu.',
    ],
  ]),
  step('payroll/history', null, [
    [
      '.head .btn-primary',
      'Riwayat',
      'Ringkasan bulan yang sudah final, bisa diekspor.',
    ],
    ['.empty-state', 'Riwayat', 'Bulan yang sudah final tampil di sini.'],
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

  function end() {
    running = null
    setCurrent(null)
  }
  function show() {
    const { steps, index } = running
    const variant = steps[index].show.find(([target]) => visible(target))
    if (!variant) return advance()
    const [target, title, text] = variant
    setCurrent({ target, title, text, index, total: steps.length })
  }
  function advance() {
    running.index++
    const following = running.steps[running.index]
    if (!following) return end()
    if (following.page === page) return show()
    setCurrent((value) => value && { ...value, moving: true })
    router.push('/' + following.page)
  }

  useEffect(() => {
    const key = `main-tour:${user.id}`
    function start(replay) {
      const steps = main.filter(
        (item) =>
          allowed.includes(item.page) &&
          (!item.need ||
            user.role === 'SUPER_ADMIN' ||
            user.permissions.includes(item.need)),
      )
      const first = steps[0]?.page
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
    if (running?.steps[running.index]?.page === page) show()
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
    if (!layer.current.open) layer.current.showModal()
    const target = find(current.target)
    if (!target) return
    target.scrollIntoView({ block: 'center' })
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
