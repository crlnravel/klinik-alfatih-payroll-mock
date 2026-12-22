import './globals.css'
export const metadata = {
  title: 'Klinik Al Fatih · Penggajian',
  robots: { index: false, follow: false },
}
const display = `try{Object.assign(document.documentElement.dataset,JSON.parse(localStorage.getItem('display')||'{}'))}catch{}`
export default function Layout({ children }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: display }} />
      </head>
      <body>{children}</body>
    </html>
  )
}
