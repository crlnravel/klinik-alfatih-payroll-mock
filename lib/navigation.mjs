const sections = [
  {
    shortcuts: true,
    links: {
      employees: 'Karyawan',
      payroll: 'Penggajian',
      accounts: 'Manajemen pengguna',
    },
  },
  { title: 'Pribadi', links: { settings: 'Profil saya' } },
  { title: 'Sistem', links: { schema: 'Skema database' } },
]
export const groups = {
  employees: { employees: 'Daftar karyawan', positions: 'Jabatan' },
  payroll: {
    payroll: 'Slip gaji',
    'payroll/history': 'Riwayat',
    'payroll/recap': 'Rekap tahunan',
    'payroll/settings': 'Pengaturan slip',
  },
  accounts: {
    accounts: 'Akun',
    'accounts/roles': 'Peran & hak akses',
    'accounts/activity': 'Aktivitas akun',
  },
}
// Where a person lands: the first of these they may open.
export const home = (allowed) =>
  ['employees', 'payroll'].find((page) => allowed.includes(page)) || 'settings'
export const pageTitle = (page) =>
  groups[parentPage(page)]?.[page] ||
  sections.find((section) => section.links[page])?.links[page]
export function parentPage(page) {
  return (
    Object.keys(groups).find((key) => Object.hasOwn(groups[key], page)) || page
  )
}
export function navigation(allowed) {
  return sections
    .map((section) => ({
      ...section,
      links: Object.entries(section.links).filter(([path]) =>
        allowed.includes(path),
      ),
    }))
    .filter((section) => section.links.length)
}
