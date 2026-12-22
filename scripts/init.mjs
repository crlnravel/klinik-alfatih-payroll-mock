import { readFile } from 'node:fs/promises'
import { transaction, pool } from '../lib/db.mjs'
import { passwordHash, emailOf } from '../lib/auth.mjs'
const demo = process.argv.includes('--demo')
if (demo && process.argv.includes('--existing'))
  throw Error('Demo requires an empty database')
const owner = emailOf(process.env.OWNER_EMAIL)
const hash = await passwordHash(process.env.OWNER_PASSWORD)
try {
  await transaction(async (db) => {
    if (!process.argv.includes('--existing'))
      await db.query(await readFile('db/schema.sql', 'utf8'))
    await db.query(await readFile('db/002_access.sql', 'utf8'))
    if (demo) {
      await db.query(await readFile('db/seed_dummy.sql', 'utf8'))
      await db.query(
        "UPDATE users SET password_hash=$1,email=$2 WHERE email='admin@example.com'",
        [hash, owner],
      )
    } else {
      // The first Super Admin needs an employee, and an employee a jabatan.
      // Migration 003 links the two by email.
      if (!process.argv.includes('--existing')) {
        const {
          rows: [position],
        } = await db.query(
          "INSERT INTO positions(name) VALUES ('Administrasi') RETURNING id",
        )
        await db.query(
          "INSERT INTO employees(employee_code,full_name,email,position_id) VALUES ('KAF-001','Admin Klinik',$1,$2)",
          [owner, position.id],
        )
      }
      await db.query(
        "INSERT INTO users(name,email,password_hash,role) VALUES ('Admin Klinik',$1,$2,'SUPER_ADMIN')",
        [owner, hash],
      )
    }
    await db.query(await readFile('db/003_employee_accounts.sql', 'utf8'))
    await db.query(await readFile('db/004_roles.sql', 'utf8'))
    await db.query(await readFile('db/005_deletion.sql', 'utf8'))
    await db.query(await readFile('db/006_monthly.sql', 'utf8'))
  })
  console.log('Account database initialized.')
} finally {
  await pool.end()
}
