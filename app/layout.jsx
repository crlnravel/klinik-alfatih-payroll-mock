import './globals.css'
export const metadata = {
  title: 'Klinik Al Fatih · Penggajian',
  robots: { index: false, follow: false },
}
export default function Layout({ children }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  )
}
