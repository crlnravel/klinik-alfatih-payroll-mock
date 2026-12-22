// Ordered by task. Only operational destinations are desktop shortcuts.
const sections = [
  {
    title: 'Data karyawan',
    shortcuts: true,
    links: { employees: 'Karyawan', positions: 'Jabatan' },
  },
  {
    title: 'Gaji dan slip',
    shortcuts: true,
    links: { payroll: 'Penggajian', send: 'Kirim slip gaji' },
  },
  {
    title: 'Administrasi',
    links: {
      settings: 'Pengaturan',
      accounts: 'Akun',
      'accounts/activity': 'Aktivitas akun',
      schema: 'Skema database',
    },
  },
  { title: 'Pribadi', links: { profile: 'Profil saya' } },
]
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
