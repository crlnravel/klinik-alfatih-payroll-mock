import argon2 from 'argon2'
import { randomBytes, createHash } from 'node:crypto'
import { check, transaction, audit } from './db.mjs'

export const cookieName = 'clinic_session'
export const duration = 8 * 3600
const digest = (token) => createHash('sha256').update(token).digest('hex')
export const can = (user, permission) =>
  !!user &&
  (user.role === 'SUPER_ADMIN' ||
    permission === 'password' ||
    user.permissions?.includes(permission) === true)
export function authorize(user, permission) {
  check(user, 'Silakan masuk kembali.', 401)
  check(can(user, permission), 'Akses ditolak.', 403)
}
export function emailOf(value) {
  const email = String(value || '')
    .trim()
    .toLowerCase()
  check(
    email.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email),
    'Email tidak valid.',
  )
  return email
}
export async function passwordHash(password) {
  check(
    typeof password === 'string' &&
      password.length >= 12 &&
      password.length <= 128,
    'Gunakan 12–128 karakter untuk kata sandi.',
  )
  return argon2.hash(password, { type: argon2.argon2id })
}
export async function currentUser(db, token, lock = false) {
  if (!token || !/^[a-f0-9]{64}$/.test(token)) return null
  const { rows } = await db.query(
    `SELECT u.id,u.email,u.name,u.role,r.name AS role_name,r.permissions FROM sessions s JOIN users u ON u.id=s.user_id JOIN access_roles r ON r.code=u.role
    WHERE s.digest=$1 AND s.expires_at>now() AND u.is_active ${lock ? 'FOR UPDATE OF u,s' : ''}`,
    [digest(token)],
  )
  return rows[0] || null
}
let dummy
export async function login(body) {
  const email = emailOf(body.email)
  check(typeof body.password === 'string' && body.password.length <= 128)
  return transaction(async (db) => {
    const limit = await db.query(
      `INSERT INTO login_attempts VALUES ($1,1,now())
      ON CONFLICT(email) DO UPDATE SET attempts=CASE WHEN login_attempts.started_at<now()-interval '10 minutes'
        THEN 1 ELSE login_attempts.attempts+1 END,
      started_at=CASE WHEN login_attempts.started_at<now()-interval '10 minutes' THEN now() ELSE login_attempts.started_at END
      RETURNING attempts`,
      [email],
    )
    check(
      limit.rows[0].attempts <= 10,
      'Terlalu banyak percobaan masuk untuk email ini. Coba lagi dalam 10 menit.',
      429,
    )
    const {
      rows: [user],
    } = await db.query('SELECT * FROM users WHERE lower(email)=$1 FOR UPDATE', [
      email,
    ])
    dummy ??= argon2.hash(randomBytes(32))
    const valid = await argon2.verify(
      user?.password_hash?.startsWith('$argon2id$')
        ? user.password_hash
        : await dummy,
      body.password,
    )
    if (!valid || !user?.is_active) return null
    const token = randomBytes(32).toString('hex')
    await db.query(
      "DELETE FROM login_attempts WHERE email=$1 OR started_at<now()-interval '1 day'",
      [email],
    )
    await db.query('DELETE FROM sessions WHERE expires_at<=now()')
    await db.query(
      "INSERT INTO sessions(digest,user_id,expires_at) VALUES ($1,$2,now()+$3*interval '1 second')",
      [digest(token), user.id, duration],
    )
    await db.query('UPDATE users SET last_login_at=now() WHERE id=$1', [
      user.id,
    ])
    await audit(db, user.id, 'LOGIN', 'user', user.id)
    return token
  })
}
export async function logout(db, token) {
  await db.query('DELETE FROM sessions WHERE digest=$1', [digest(token)])
}
export async function manage(db, actor, b) {
  authorize(actor, 'accounts')
  const name = String(b.name || '').trim(),
    email = emailOf(b.email)
  check(
    name &&
      name.length <= 100 &&
      typeof b.role === 'string' &&
      (await db.query('SELECT code FROM access_roles WHERE code=$1', [b.role]))
        .rowCount,
  )
  check(typeof b.active === 'boolean')
  const hash = b.password || !b.id ? await passwordHash(b.password) : null
  const employee = String(b.employee_id ?? '')
  check(/^[1-9][0-9]{0,17}$/.test(employee), 'Pilih karyawan.')
  check(
    (await db.query('SELECT id FROM employees WHERE id=$1', [employee]))
      .rowCount,
    'Karyawan tidak ditemukan.',
  )
  check(
    !(
      await db.query('SELECT id FROM users WHERE employee_id=$1 AND id<>$2', [
        employee,
        b.id || 0,
      ])
    ).rowCount,
    'Karyawan sudah memiliki akun.',
    409,
  )
  const values = [name, email, b.role, b.active, hash, employee]
  let before, id
  if (b.id) {
    ;[before] = (
      await db.query(
        'SELECT id,name,email,role,is_active,employee_id FROM users WHERE id=$1 FOR UPDATE',
        [b.id],
      )
    ).rows
    check(before, 'Akun tidak ditemukan.', 404)
    check(
      before.id !== actor.id,
      'Gunakan profil untuk mengubah kata sandi sendiri.',
    )
    if (
      before.role === 'SUPER_ADMIN' &&
      before.is_active &&
      (!b.active || b.role !== 'SUPER_ADMIN')
    ) {
      const others = await db.query(
        "SELECT id FROM users WHERE role='SUPER_ADMIN' AND is_active AND id<>$1",
        [before.id],
      )
      check(others.rowCount, 'Super Admin terakhir harus tetap aktif.')
    }
    id = before.id
    await db.query(
      'UPDATE users SET name=$1,email=$2,role=$3,is_active=$4,password_hash=coalesce($5,password_hash),employee_id=$6 WHERE id=$7',
      [...values, id],
    )
    await db.query('DELETE FROM sessions WHERE user_id=$1', [id])
  } else {
    const result = await db.query(
      'INSERT INTO users(name,email,role,is_active,password_hash,employee_id) VALUES ($1,$2,$3,$4,$5,$6) RETURNING id',
      values,
    )
    id = result.rows[0].id
  }
  await audit(
    db,
    actor.id,
    b.id ? 'UPDATE' : 'CREATE',
    'user',
    id,
    before || null,
    {
      name,
      email,
      role: b.role,
      is_active: b.active,
      employee_id: employee,
      password_changed: !!hash,
    },
  )
}
// The acting owner can never delete themselves, so one active owner remains.
export async function removeAccount(db, actor, id) {
  authorize(actor, 'accounts')
  const {
    rows: [user],
  } = await db.query(
    'SELECT id,name,email,role,is_active,employee_id FROM users WHERE id=$1 FOR UPDATE',
    [id],
  )
  check(user, 'Akun tidak ditemukan.', 404)
  check(user.id !== actor.id, 'Akun Anda sendiri tidak bisa dihapus.')
  await audit(db, actor.id, 'DELETE', 'user', user.id, user, null)
  await db.query('DELETE FROM users WHERE id=$1', [user.id])
  return user
}
export async function changePassword(db, actor, b) {
  const {
    rows: [user],
  } = await db.query('SELECT password_hash FROM users WHERE id=$1', [actor.id])
  check(
    typeof b.current === 'string' &&
      (await argon2.verify(user.password_hash, b.current)),
    'Kata sandi saat ini salah.',
  )
  await db.query('UPDATE users SET password_hash=$1 WHERE id=$2', [
    await passwordHash(b.password),
    actor.id,
  ])
  await db.query('DELETE FROM sessions WHERE user_id=$1', [actor.id])
  await audit(db, actor.id, 'PASSWORD_CHANGE', 'user', actor.id)
}
