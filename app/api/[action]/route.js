import { NextResponse } from 'next/server'
import { check, transaction, Problem, audit } from '../../../lib/db.mjs'
import {
  authorize,
  login,
  logout,
  manage,
  changePassword,
  currentUser,
  cookieName,
  duration,
} from '../../../lib/auth.mjs'
import { mutate } from '../../../lib/payroll.mjs'
import { queue } from '../../../lib/mail.mjs'

import { saveRoles } from '../../../lib/roles.mjs'
const actions = {
  roles: 'accounts',
  accounts: 'accounts',
  password: 'password',
  position: 'directory',
  employee: 'directory',
  import: 'directory',
  settings: 'settings',
  amounts: 'write',
  period: 'write',
  finalize: 'write',
  send: 'slips',
  logout: 'password',
}
function reply(body, status = 200) {
  return NextResponse.json(body, {
    status,
    headers: { 'Cache-Control': 'no-store' },
  })
}
export async function POST(request, { params }) {
  try {
    const origin = process.env.APP_ORIGIN
    check(
      origin &&
        request.headers.get('origin') === origin &&
        request.headers.get('content-type')?.split(';')[0] ===
          'application/json',
      'Permintaan ditolak.',
      403,
    )
    check(Number(request.headers.get('content-length') || 0) <= 1048576)
    const { action } = await params
    const input = await request.json().catch(() => null)
    check(input && typeof input === 'object' && !Array.isArray(input))
    const cookie = {
      httpOnly: true,
      secure: origin.startsWith('https://'),
      sameSite: 'lax',
      path: '/',
    }
    if (action === 'login') {
      const token = await login(input)
      check(token, 'Email atau kata sandi salah.', 401)
      const response = reply({ ok: true })
      response.cookies.set(cookieName, token, { ...cookie, maxAge: duration })
      return response
    }
    check(Object.hasOwn(actions, action), 'Tidak ditemukan.', 404)
    const token = request.cookies.get(cookieName)?.value
    const result = await transaction(async (db) => {
      // Serialize account lifecycle operations before locking the acting session.
      if (action === 'accounts' || action === 'roles')
        await db.query('SELECT pg_advisory_xact_lock(412671)')
      else await db.query('SELECT pg_advisory_xact_lock_shared(412671)')
      const actor = await currentUser(db, token, true)
      authorize(actor, actions[action])
      switch (action) {
        case 'roles':
          return saveRoles(db, actor, input)
        case 'accounts':
          return manage(db, actor, input)
        case 'password':
          return changePassword(db, actor, input)
        case 'logout':
          await logout(db, token)
          return audit(db, actor.id, 'LOGOUT', 'user', actor.id)
        case 'send':
          return queue(db, actor, input)
        default:
          return mutate(db, actor, action, input)
      }
    })
    const response = reply(result || { ok: true })
    if (['logout', 'password'].includes(action))
      response.cookies.set(cookieName, '', { ...cookie, maxAge: 0 })
    return response
  } catch (error) {
    if (error instanceof Problem)
      return reply({ error: error.message }, error.status)
    if (error.code === '23505')
      return reply(
        { error: 'Data sudah ada. Periksa kode, email, nama, atau periode.' },
        409,
      )
    if (/^2[23]/.test(error.code))
      return reply({ error: 'Periksa data yang dimasukkan.' }, 400)
    console.error('Request failed', error.code || error.name)
    return reply({ error: 'Permintaan gagal. Coba lagi.' }, 500)
  }
}
