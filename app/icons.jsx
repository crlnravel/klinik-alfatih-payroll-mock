// Line icons on a 24px grid. Decorative: the button's text is its name.
const paths = {
  plus: 'M12 5v14M5 12h14',
  check: 'M5 12l4.5 4.5L19 7',
  x: 'M6 6l12 12M6 18L18 6',
  trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
  pencil: 'M4 20l1-4L16 5l3 3L8 19l-4 1zM14 7l3 3',
  upload: 'M12 15V4M8 8l4-4 4 4M5 15v5h14v-5',
  download: 'M12 4v11M8 11l4 4 4-4M5 17v3h14v-3',
  eye: 'M2 12s3.5-6.5 10-6.5S22 12 22 12s-3.5 6.5-10 6.5S2 12 2 12zM12 9.5a2.5 2.5 0 100 5 2.5 2.5 0 000-5z',
  back: 'M19 12H5M11 6l-6 6 6 6',
  next: 'M5 12h14M13 6l6 6-6 6',
  send: 'M21 4L3 11l7 3 3 7 8-17zM10 14l5-5',
  lock: 'M6 11h12v9H6zM9 11V8a3 3 0 016 0v3',
  key: 'M8 11a4 4 0 100 8 4 4 0 000-8zM11 12l9-9M16 7l3 3',
  shield: 'M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3z',
  ban: 'M12 3a9 9 0 100 18 9 9 0 000-18zM6 6l12 12',
  copy: 'M9 9h11v11H9zM5 15H4V4h11v1',
  refresh: 'M20 7v5h-5M19 12a7 7 0 10-2 5',
  help: 'M12 3a9 9 0 100 18 9 9 0 000-18zM9.5 9.5a2.5 2.5 0 114 2c-1 .7-1.5 1.2-1.5 2.5M12 17h.01',
  logout: 'M10 4H5v16h5M15 8l4 4-4 4M19 12H9',
  login: 'M14 4h5v16h-5M10 8l4 4-4 4M14 12H4',
}
export default function Icon({ name }) {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  )
}
// A dialog's main button says what it does; its icon follows the wording.
export const iconFor = (label) =>
  [
    [/^Hapus/, 'trash'],
    [/^Lanjut/, 'next'],
    [/kirim/i, 'send'],
    [/^(Tambah|Buat)/, 'plus'],
    [/^Finalisasi/, 'lock'],
    [/^Impor/, 'upload'],
    [/^Masuk/, 'login'],
    [/^Nonaktifkan/, 'ban'],
  ].find(([pattern]) => pattern.test(label))?.[1] || 'check'
