import { cookies } from 'next/headers'
import { notFound, redirect } from 'next/navigation'
import { pool } from '../../lib/db.mjs'
import { currentUser, cookieName, can } from '../../lib/auth.mjs'
import { pages, load } from '../../lib/payroll.mjs'
import Dashboard from '../dashboard'
export const dynamic = 'force-dynamic'
export default async function Page({ params, searchParams }) {
  const { path = [] } = await params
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
  if (detail && !data.people.length) notFound()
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
