import pg from 'pg'
if (!process.env.DATABASE_URL) throw Error('DATABASE_URL is required')
export const pool = (globalThis.payrollPool ??= new pg.Pool({
  connectionString: process.env.DATABASE_URL,
  max: 10,
  connectionTimeoutMillis: 5000,
}))
export class Problem extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}
export function check(ok, message = 'Data tidak valid.', status = 400) {
  if (!ok) throw new Problem(status, message)
}
export async function transaction(run) {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const value = await run(client)
    await client.query('COMMIT')
    return value
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}
export async function audit(
  db,
  actor,
  action,
  type,
  id,
  before = null,
  after = null,
) {
  // Names are copied so history still reads after an account is deleted.
  await db.query(
    `INSERT INTO audit_logs(user_id,action,entity_type,entity_id,old_values,new_values,actor_name,target_name)
    VALUES ($1::bigint,$2,$3::text,$4::bigint,$5,$6,(SELECT name FROM users WHERE id=$1::bigint),
      (SELECT name FROM users WHERE id=$4::bigint AND $3::text='user'))`,
    [actor, action, type, id, before, after],
  )
}
