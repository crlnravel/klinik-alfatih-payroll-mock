'use client'
import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { parentPage } from '../lib/navigation.mjs'

// One tour per section, continuing across its tabs, five steps at most.
// A step lists [target, title, text] variants; the first one on screen wins.
const step = (page, show, need) => ({ page, show, need })
const primary = '.head .btn-primary, .empty-state .btn-primary'
const tours = {
  employees: [
    step('employees', [
      [
        primary,
        'Tambah karyawan',
        'Isi identitas, jabatan, dan rekening. Gaji diisi setelahnya.',
      ],
    ]),
    step('employees', [
      [
        '.head .import-open',
        'Impor CSV',
        'Untuk banyak karyawan: unduh templat, isi, lalu unggah sekaligus.',
      ],
    ]),
    step('employees', [
      [
        '.toolbar',
        'Cari dan saring',
        'Cari lewat nama, kode, atau email. Saring menurut status dan jabatan.',
      ],
    ]),
    step('employees', [
      [
        'tbody tr',
        'Detail karyawan',
        'Klik satu baris untuk melihat data dan gajinya.',
      ],
      [
        '.empty-state',
        'Daftar karyawan',
        'Karyawan yang ditambahkan tampil di sini.',
      ],
    ]),
    step('positions', [
      [
        primary,
        'Jabatan',
        'Tambah jabatan di tab ini. Setiap karyawan punya satu jabatan.',
      ],
    ]),
  ],
  payroll: [
    step('payroll', [
      [
        '.period-context',
        'Periode',
        'Periode bulan ini dibuat otomatis dari data karyawan.',
      ],
    ]),
    step(
      'payroll',
      [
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
        ['.toolbar', 'Slip karyawan', 'Klik satu baris untuk melihat slipnya.'],
        [
          '.empty-state',
          'Slip karyawan',
          'Slip tiap karyawan aktif tampil di sini.',
        ],
      ],
      'write',
    ),
    step('payroll/history', [
      [
        '.head .btn-primary',
        'Riwayat gaji',
        'Ringkasan tiap periode final. Atur rentang waktunya, lalu ekspor.',
      ],
      [
        '.empty-state',
        'Riwayat gaji',
        'Periode yang sudah final tampil di sini.',
      ],
    ]),
    step('payroll/settings', [
      [
        '.field:has([name=email_body])',
        'Isi email',
        'Teks pengantar slip. {{nama}}, {{bulan}}, dan {{tahun}} diisi otomatis.',
      ],
    ]),
    step('payroll/settings', [
      [
        '[data-tour=preview]',
        'Pratinjau',
        'Lihat email dan slip sebelum disimpan.',
      ],
    ]),
  ],
  accounts: [
    step('accounts', [
      [
        primary,
        'Tambah akun',
        'Beri karyawan akses masuk. Satu karyawan punya satu akun.',
      ],
    ]),
    step('accounts', [
      [
        'tbody tr',
        'Detail akun',
        'Buka satu akun untuk mengubah peran, status, atau kata sandinya.',
      ],
    ]),
    step('accounts/roles', [
      [
        'table.permissions thead',
        'Peran & hak akses',
        'Setiap kolom adalah satu peran. Centang izin yang boleh dipakainya.',
      ],
    ]),
    step('accounts/roles', [
      [
        primary,
        'Tambah peran',
        'Buat peran baru kalau butuh gabungan izin yang berbeda.',
      ],
    ]),
    step('accounts/activity', [
      [
        '.toolbar',
        'Aktivitas akun',
        'Lihat siapa yang masuk, keluar, atau mengubah akun.',
      ],
    ]),
  ],
  'employees/detail': [
    step('employees/detail', [
      ['.subnav', 'Data dan gaji', 'Gaji bulanan diisi di tab Gaji.'],
    ]),
    step('employees/detail', [
      [primary, 'Simpan', 'Perubahan baru berlaku setelah disimpan.'],
    ]),
  ],
  'accounts/detail': [
    step('accounts/detail', [
      [
        '.action-group',
        'Aksi',
        'Peran, kata sandi, dan status akun diubah di sini.',
      ],
    ]),
  ],
  settings: [
    step('settings', [
      [
        '.action-group',
        'Kata sandi',
        'Setelah diganti, Anda perlu masuk lagi.',
      ],
    ]),
  ],
}

// Only the page itself; the tour's own buttons must never be a target.
const find = (selector) =>
  document.querySelector(
    selector
      .split(',')
      .map((part) => 'main ' + part.trim())
      .join(','),
  )
const visible = (selector) => !!find(selector)?.getClientRects().length

// Kept outside React so a tour survives moving to the next tab.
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
    const section =
      page.endsWith('/detail') || page === 'settings' ? page : parentPage(page)
    const key = `section-tour-2:${user.id}:${section}`
    function start(replay) {
      const steps = (tours[section] || []).filter(
        (item) =>
          allowed.includes(item.page.replace('/detail', '')) &&
          (!item.need ||
            user.role === 'SUPER_ADMIN' ||
            user.permissions.includes(item.need)),
      )
      // Begin with the tab the person opened, then carry on to the others.
      const from = steps.findIndex((item) => item.page === page)
      if (from < 0 || document.querySelector('dialog[open]')) return
      try {
        if (!replay && localStorage.getItem(key)) return
        // Marked on show, so leaving the page never brings it back.
        localStorage.setItem(key, '1')
      } catch {
        if (!replay) return
      }
      running = {
        steps: [...steps.slice(from), ...steps.slice(0, from)],
        index: 0,
      }
      show()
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
            {last ? 'Selesai' : 'Lanjut'}
          </button>
        </div>
      </div>
    </dialog>
  )
}
