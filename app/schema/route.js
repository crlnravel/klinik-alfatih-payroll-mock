import { readFile } from 'node:fs/promises'
import { currentUser, can, cookieName } from '../../lib/auth.mjs'
import { pool } from '../../lib/db.mjs'
export async function GET(request) {
  const user = await currentUser(pool, request.cookies.get(cookieName)?.value)
  if (!can(user, 'schema'))
    return new Response('Akses ditolak', { status: user ? 403 : 401 })
  return new Response(
    await readFile('db/erd/erd-payroll-klinik-al-fatih.png'),
    { headers: { 'Content-Type': 'image/png', 'Cache-Control': 'no-store' } },
  )
}
