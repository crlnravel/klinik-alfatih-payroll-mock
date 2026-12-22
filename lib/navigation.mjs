const sections = [
  {
    title: 'Menu utama',
    shortcuts: true,
    links: {
      employees: 'Karyawan',
      payroll: 'Penggajian',
      accounts: 'Manajemen pengguna',
    },
  },
  { title: 'Pribadi', links: { settings: 'Pengaturan profil' } },
  { title: 'Sistem', links: { schema: 'Skema database' } },
]
export const groups = {
  employees: { employees: 'Daftar karyawan', positions: 'Jabatan' },
  payroll: {
    payroll: 'Daftar gaji',
    send: 'Slip gaji',
    'payroll/settings': 'Pengaturan slip',
  },
  accounts: {
    accounts: 'Akun',
    'accounts/activity': 'Aktivitas akun',
    'accounts/roles': 'Peran & hak akses',
  },
}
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
