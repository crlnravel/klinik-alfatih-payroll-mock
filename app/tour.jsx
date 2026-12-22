'use client'
import { useEffect, useRef, useState } from 'react'

// [target, title, text]. A step shows only when its target is on screen,
// and each page shows at most three.
const action = '.head .btn-primary'
const filter = '.toolbar .filter-menu'
const tab = (path) => `.subnav a[href="/${path}"], .subnav a[href^="/${path}?"]`
const tours = {
  employees: [
    [tab('positions'), 'Mulai dari jabatan', 'Setiap karyawan butuh jabatan.'],
    [action, 'Tambah karyawan', 'Isi datanya satu per satu.'],
    ['.head .import-open', 'Impor CSV', 'Untuk banyak karyawan sekaligus.'],
  ],
  'employees/detail': [
    ['.subnav', 'Data dan akun', 'Pindah antara data karyawan dan akunnya.'],
    ['[data-tour=preview]', 'Pratinjau', 'Cek perubahan sebelum disimpan.'],
    [action, 'Simpan', 'Perubahan baru berlaku setelah disimpan.'],
  ],
  positions: [
    [action, 'Tambah jabatan', 'Misalnya Perawat, Bidan, atau Kasir.'],
    [tab('employees'), 'Lanjut ke karyawan', 'Setelah jabatan ada.'],
  ],
  payroll: [
    [
      '[data-tour=new-period]',
      'Buat periode',
      'Pilih bulan dan tahun. Slip dibuat untuk semua karyawan aktif.',
    ],
    ['.period-context', 'Periode', 'Ganti bulan atau buat periode baru.'],
    [
      '[data-tour=finalize]',
      'Finalisasi',
      'Setelah final, angka gaji terkunci.',
    ],
    [tab('send'), 'Kirim slip', 'Slip periode final dikirim dari sini.'],
  ],
  send: [
    ['.period-context', 'Periode', 'Hanya periode final yang bisa dikirim.'],
    [filter, 'Status kirim', 'Saring yang gagal atau belum terkirim.'],
    ['[data-tour=send-all]', 'Kirim sekaligus', 'Semua slip yang siap.'],
    [
      '.empty-state a[href="/payroll"]',
      'Mulai dari daftar gaji',
      'Slip muncul setelah periode difinalisasi.',
    ],
  ],
  'payroll/settings': [
    ['[name=slip_signer_name]', 'Penandatangan', 'Tercetak di bawah slip.'],
    [
      '[name=email_body]',
      'Isi email',
      '{{nama}}, {{bulan}}, dan {{tahun}} terisi otomatis.',
    ],
    [action, 'Simpan', 'Perubahan baru berlaku setelah disimpan.'],
  ],
  accounts: [
    [action, 'Tambah akun', 'Satu akun untuk satu karyawan.'],
    [filter, 'Saring peran', 'Pilih satu atau beberapa peran.'],
    [tab('accounts/roles'), 'Hak akses', 'Atur izin tiap peran.'],
  ],
  'accounts/detail': [
    ['.subnav', 'Data dan akun', 'Pindah antara data karyawan dan akunnya.'],
    [action, 'Kelola akun', 'Ubah peran, status, atau kata sandi.'],
  ],
  'accounts/activity': [
    ['.search-box', 'Cari pengguna', 'Ketik nama pengguna.'],
    [filter, 'Jenis aktivitas', 'Pilih satu atau beberapa.'],
  ],
  'accounts/roles': [
    ['.role-scroll', 'Hak akses', 'Centang izin untuk tiap peran.'],
    [action, 'Tambah peran', 'Buat peran dengan izin sendiri.'],
  ],
  settings: [
    ['.my-employee', 'Profil kamu', 'Data karyawan yang terhubung ke akun.'],
    ['.editor', 'Kata sandi', 'Setelah diganti, kamu perlu masuk lagi.'],
  ],
}

const visible = (el) => !!el && el.getClientRects().length > 0

export default function Tour({ user, page }) {
  const [steps, setSteps] = useState([])
  const [index, setIndex] = useState(0)
  const card = useRef(null)
  const step = steps[index]

  useEffect(() => {
    const key = `tour:${user}:${page}`
    function start(replay) {
      const found = (tours[page] || [])
        .filter(([target]) => visible(document.querySelector(target)))
        .slice(0, 3)
      if (!found.length || document.querySelector('dialog[open]')) return
      try {
        if (!replay && localStorage.getItem(key)) return
        // Marked on show, so leaving the page never brings it back.
        localStorage.setItem(key, '1')
      } catch {
        if (!replay) return
      }
      setIndex(0)
      setSteps(found)
    }
    const timer = setTimeout(() => start(false), 500)
    const replay = () => start(true)
    window.addEventListener('tour:start', replay)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('tour:start', replay)
    }
  }, [user, page])

  useEffect(() => {
    if (!step) return
    const target = document.querySelector(step[0])
    if (!target) return setSteps([])
    target.classList.add('tour-target')
    target.scrollIntoView({ block: 'nearest' })
    function place() {
      const box = card.current
      if (!box) return
      if (innerWidth <= 760) {
        // Phones use a bottom sheet, or a top one if the target is down low.
        const low = target.getBoundingClientRect().top > innerHeight / 2
        box.style.cssText = low ? 'top:12px' : 'bottom:12px'
        return
      }
      const at = target.getBoundingClientRect()
      const width = box.offsetWidth,
        height = box.offsetHeight
      const left = Math.max(12, Math.min(at.left, innerWidth - width - 12))
      let top = at.bottom + 12
      if (top + height > innerHeight - 12)
        top = Math.max(12, at.top - height - 12)
      box.style.cssText = `left:${left}px;top:${top}px`
    }
    place()
    const escape = (e) => e.key === 'Escape' && setSteps([])
    window.addEventListener('resize', place)
    window.addEventListener('scroll', place, true)
    window.addEventListener('keydown', escape)
    return () => {
      target.classList.remove('tour-target')
      window.removeEventListener('resize', place)
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('keydown', escape)
    }
  }, [step])

  if (!step) return null
  const last = index === steps.length - 1
  return (
    <div className="tour" ref={card} role="dialog" aria-label="Tur halaman">
      <div aria-live="polite">
        <h2>{step[1]}</h2>
        <p>{step[2]}</p>
      </div>
      <div className="tour-foot">
        <span>
          {index + 1}/{steps.length}
        </span>
        {!last && (
          <button className="btn btn-sm btn-link" onClick={() => setSteps([])}>
            Lewati
          </button>
        )}
        <button
          className="btn btn-sm btn-primary"
          onClick={() => (last ? setSteps([]) : setIndex(index + 1))}
        >
          {last ? 'Selesai' : 'Lanjut'}
        </button>
      </div>
    </div>
  )
}
