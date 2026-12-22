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
        'Isi identitas, jabatan, rekening, dan gaji bulanan karyawan baru.',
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
        'Klik satu baris untuk melihat dan mengubah datanya.',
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
    step(
      'payroll',
      [
        [
          '[data-tour=finalize]',
          'Finalisasi periode',
          'Setelah angkanya benar, finalisasi untuk mengunci gaji bulan ini.',
        ],
        [
          '[data-tour=new-period]',
          'Buat periode baru',
          'Pilih bulan dan tahun. Slip dibuat untuk semua karyawan aktif.',
        ],
      ],
      'write',
    ),
    step('payroll', [
      [
        'tbody tr',
        'Rincian gaji',
        'Buka satu baris untuk melihat komponen gaji. Draf masih bisa diubah.',
      ],
      [
        '.empty-state',
        'Daftar gaji',
        'Gaji tiap karyawan tampil di sini setelah periode dibuat.',
      ],
    ]),
    step('send', [
      [
        '.toolbar',
        'Kirim slip gaji',
        'Cari karyawan atau saring status kirim, lalu buka barisnya untuk mengirim.',
      ],
      [
        '.empty-state',
        'Slip gaji',
        'Slip bisa dikirim lewat email setelah periode difinalisasi.',
      ],
    ]),
    step('payroll/settings', [
      [
        '.field:has([name=slip_signer_name])',
        'Penandatangan slip',
        'Nama ini tercetak di bagian bawah slip gaji.',
      ],
    ]),
    step('payroll/settings', [
      [
        '.field:has([name=email_body])',
        'Isi email',
        'Teks pengantar slip. {{nama}}, {{bulan}}, dan {{tahun}} diisi otomatis.',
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
    step('accounts/activity', [
      [
        '.toolbar',
        'Aktivitas akun',
        'Lihat siapa yang masuk, keluar, atau mengubah akun.',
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
  ],
  'employees/detail': [
    step('employees/detail', [
      [
        '.subnav',
        'Karyawan dan akun',
        'Pindah antara data karyawan dan akunnya.',
      ],
    ]),
    step('employees/detail', [
      [
        '[data-tour=preview]',
        'Pratinjau',
        'Periksa hasil perubahan sebelum disimpan.',
      ],
    ]),
    step('employees/detail', [
      [primary, 'Simpan', 'Perubahan baru berlaku setelah disimpan.'],
    ]),
  ],
  'accounts/detail': [
    step('accounts/detail', [
      [
        '.subnav',
        'Karyawan dan akun',
        'Pindah antara data karyawan dan akunnya.',
      ],
    ]),
    step('accounts/detail', [
      [
        'button.btn-primary',
        'Ubah akun',
        'Atur peran, status, dan kata sandi.',
      ],
      [
        'a.btn-primary',
        'Pengaturan profil',
        'Kata sandi akun sendiri diubah di sini.',
      ],
    ]),
  ],
  settings: [
    step('settings', [
      [
        '.my-employee',
        'Profil Anda',
        'Akun ini terhubung ke data karyawan berikut.',
      ],
    ]),
    step('settings', [
      [
        '.editor',
        'Ubah kata sandi',
        'Setelah disimpan, Anda perlu masuk lagi.',
      ],
    ]),
  ],
}

const visible = (selector) =>
  !!document.querySelector(selector)?.getClientRects().length

// Kept outside React so a tour survives moving to the next tab.
let running = null

export default function Tour({ user, page, allowed, period }) {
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
    router.push('/' + following.page + (period ? '?period=' + period : ''))
  }

  useEffect(() => {
    const section =
      page.endsWith('/detail') || page === 'settings' ? page : parentPage(page)
    const key = `section-tour:${user.id}:${section}`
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
    const target = document.querySelector(current.target)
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
