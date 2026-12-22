import { randomBytes } from 'node:crypto'
import { check, audit } from './db.mjs'
import { rights, requiresPayroll } from './permissions.mjs'
import { authorize } from './auth.mjs'

export async function saveRoles(db, actor, input) {
  authorize(actor, 'accounts')
  if (input.remove) {
    const { code, revision } = input.remove
    check(
      typeof code === 'string' && code !== 'SUPER_ADMIN',
      'Super Admin dilindungi.',
    )
    const role = (
      await db.query('SELECT * FROM access_roles WHERE code=$1 FOR UPDATE', [
        code,
      ])
    ).rows[0]
    check(
      role && role.revision === revision,
      'Peran telah berubah. Muat ulang halaman.',
      409,
    )
    check(
      !(await db.query('SELECT 1 FROM users WHERE role=$1 LIMIT 1', [code]))
        .rowCount,
      'Peran masih digunakan oleh akun aktif atau nonaktif.',
      409,
    )
    await db.query('DELETE FROM access_roles WHERE code=$1', [code])
    await audit(db, actor.id, 'ROLE_DELETE', 'role', null, role, null)
    return
  }
  const changes = input.changes
  check(Array.isArray(changes) && changes.length > 0 && changes.length <= 100)
  for (const change of changes) {
    check(change && Array.isArray(change.permissions))
    const permissions = [...new Set(change.permissions)]
    check(
      permissions.every(
        (key) => typeof key === 'string' && Object.hasOwn(rights, key),
      ),
    )
    check(
      permissions.includes('payroll') ||
        !permissions.some((key) => requiresPayroll.includes(key)),
      'Aktifkan akses lihat gaji terlebih dahulu.',
    )
    let before = null,
      after
    if (change.code === undefined) {
      const name =
        typeof change.name === 'string'
          ? change.name.trim().replace(/\s+/g, ' ')
          : ''
      check(
        name.length >= 2 && name.length <= 48,
        'Nama peran harus terdiri dari 2–48 karakter.',
      )
      const code = 'R_' + randomBytes(8).toString('hex')
      after = (
        await db.query(
          'INSERT INTO access_roles(code,name,permissions) VALUES ($1,$2,$3) RETURNING *',
          [code, name, permissions],
        )
      ).rows[0]
    } else {
      check(
        typeof change.code === 'string' && change.code !== 'SUPER_ADMIN',
        'Super Admin dilindungi.',
      )
      before = (
        await db.query('SELECT * FROM access_roles WHERE code=$1 FOR UPDATE', [
          change.code,
        ])
      ).rows[0]
      check(
        before && before.revision === change.revision,
        'Peran telah berubah. Muat ulang halaman.',
        409,
      )
      after = (
        await db.query(
          'UPDATE access_roles SET permissions=$1,revision=revision+1 WHERE code=$2 RETURNING *',
          [permissions, before.code],
        )
      ).rows[0]
      await db.query(
        'DELETE FROM sessions s USING users u WHERE u.id=s.user_id AND u.role=$1',
        [before.code],
      )
    }
    await audit(
      db,
      actor.id,
      before ? 'ROLE_UPDATE' : 'ROLE_CREATE',
      'role',
      null,
      before,
      after,
    )
  }
}
