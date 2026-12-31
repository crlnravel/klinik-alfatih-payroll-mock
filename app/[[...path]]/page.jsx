import { cookies, headers } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { pool } from '../../lib/db.mjs'
import { currentUser, cookieName, can } from '../../lib/auth.mjs'
import { pages, load } from '../../lib/payroll.mjs'
import { pageTitle } from '../../lib/navigation.mjs'
import Dashboard from '../dashboard'
export const dynamic = 'force-dynamic'
export async function generateMetadata({ params }) {
  const { path = [] } = await params
  const detail = /^[0-9]+$/.test(path[1] || '')
  const name =
    path[0] === 'login' ? 'Masuk' : pageTitle(detail ? path[0] : path.join('/'))
  return name ? { title: name + ' · Klinik Al Fatih' } : {}
}
export default async function Page({ params, searchParams }) {
  const { path = [] } = await params
  // Signing in only works over HTTPS, so send plain HTTP visitors there.
  const site = process.env.APP_ORIGIN
  if (
    site?.startsWith('https://') &&
    (await headers()).get('x-forwarded-proto') === 'http'
  ) {
    const search = new URLSearchParams(await searchParams)
    redirect(
      site +
        '/' +
        path.map(encodeURIComponent).join('/') +
        (search.size ? '?' + search : ''),
    )
  }
  const user = await currentUser(pool, (await cookies()).get(cookieName)?.value)
  if (!user) {
    if (path[0] !== 'login') redirect('/login')
    return <Dashboard />
  }
  const home = can(user, 'directory')
    ? 'employees'
    : can(user, 'payroll')
      ? 'payroll'
      : 'settings'
  if (!path.length || path[0] === 'login') redirect('/' + home)
  if (path[0] === 'boards') redirect('/' + home)
  if (path.join('/') === 'profile') redirect('/settings')
  if (path.join('/') === 'send') redirect('/payroll')
  if (path.join('/') === 'menu') redirect('/' + home)
  // Your own account is your profile.
  if (path.join('/') === 'accounts/' + user.id) redirect('/settings')
  const detail =
    path.length === 2 &&
    ['accounts', 'employees'].includes(path[0]) &&
    /^[1-9][0-9]{0,17}$/.test(path[1])
  const page = detail ? path[0] : path.join('/')
  if (!Object.hasOwn(pages, page)) notFound()
  if (!can(user, pages[page]))
    return (
      <main className="main">
        <h1>Akses ditolak</h1>
        <a href="/">Kembali</a>
      </main>
    )
  const query = await searchParams
  const data = await load(
    pool,
    user,
    page,
    query.period,
    detail ? path[1] : null,
    query,
  )
  if (detail && !data.people.some((p) => p.id === path[1])) notFound()
  return (
    <Dashboard
      page={page}
      user={user}
      data={data}
      allowed={[
        ...Object.keys(pages).filter((p) => can(user, pages[p])),
        ...(can(user, 'schema') ? ['schema'] : []),
      ]}
    />
  )
}
