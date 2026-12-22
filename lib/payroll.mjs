import { audit, check } from './db.mjs'
import { authorize, can } from './auth.mjs'

export const pages = {
  accounts: 'accounts',
  'accounts/activity': 'accounts',
  employees: 'directory',
  positions: 'directory',
  payroll: 'payroll',
  send: 'slips',
  'payroll/settings': 'settings',
  settings: 'password',
  menu: 'password',
  'accounts/roles': 'accounts',
}
// Records that migration 003 created only so an existing login has an employee.
const loginOnly = `(NOT e.is_active AND coalesce(e.notes,'') LIKE 'Migrasi akun.%')`
export async function load(db, user, page, period, detail = null, query = {}) {
  authorize(user, pages[page])
  const rows = async (sql, args = []) => (await db.query(sql, args)).rows
  const roles = () =>
    rows(
      `SELECT r.*,EXISTS(SELECT 1 FROM users WHERE role=r.code) AS assigned,(SELECT count(*)::int FROM users u WHERE u.role=r.code AND u.is_active) as members FROM access_roles r ORDER BY CASE code WHEN 'SUPER_ADMIN' THEN 0 WHEN 'ADMIN' THEN 1 WHEN 'VIEWER' THEN 2 ELSE 3 END,lower(name)`,
    )
  if (page === 'accounts/roles') return { roles: await roles() }
  if (page === 'accounts')
    return {
      roles: await roles(),
      detail,
      createFor:
        !detail && typeof query.employee === 'string' ? query.employee : null,
      people: await rows(
        `SELECT u.id,u.name,u.email,u.role,u.is_active,u.employee_id,e.full_name,e.employee_code,p.name as job,e.is_active as employed,
    to_char(u.last_login_at AT TIME ZONE 'Asia/Jakarta','DD/MM/YYYY HH24:MI') as last_login,
    to_char(u.created_at AT TIME ZONE 'Asia/Jakarta','DD/MM/YYYY') as created
    FROM users u JOIN employees e ON e.id=u.employee_id JOIN positions p ON p.id=e.position_id
    WHERE ($1::bigint IS NULL OR u.id=$1) ORDER BY u.is_active DESC,lower(u.name)`,
        [detail],
      ),
      choices: await rows(
        `SELECT e.id,e.full_name,e.employee_code FROM employees e LEFT JOIN users u ON u.employee_id=e.id
    WHERE (e.is_active AND u.id IS NULL) OR u.id=$1 ORDER BY lower(e.full_name)`,
        [detail],
      ),
    }
  if (page === 'accounts/activity') {
    const q = String(query.q || '')
        .trim()
        .slice(0, 100),
      actions = String(query.action || '')
        .split(',')
        .filter((a) => /^[A-Z_]{1,30}$/.test(a))
        .slice(0, 20)
    const from = ` FROM audit_logs a JOIN users u ON u.id=a.user_id LEFT JOIN users t ON a.entity_type='user' AND t.id=a.entity_id
      WHERE a.entity_type IN ('user','role') AND (cardinality($1::text[])=0 OR a.action=ANY($1)) AND strpos(lower(concat_ws(' ',u.name,t.name)),lower($2))>0`
    const [{ total }] = await rows('SELECT count(*)::int AS total' + from, [
      actions,
      q,
    ])
    const current = Math.max(
      1,
      Math.min(Math.ceil(total / 10), parseInt(query.page, 10) || 1),
    )
    return {
      q,
      actions,
      total,
      current,
      events: await rows(
        `SELECT a.id,a.action,
        to_char(a.created_at AT TIME ZONE 'Asia/Jakarta','DD/MM/YYYY HH24:MI') AS time,
        u.name AS actor, CASE WHEN a.entity_type='role' THEN coalesce(a.new_values,a.old_values)->>'name' WHEN a.user_id <> a.entity_id THEN t.name END AS target` +
          from +
          ' ORDER BY a.id DESC LIMIT 10 OFFSET $3',
        [actions, q, (current - 1) * 10],
      ),
    }
  }
  if (page === 'settings')
    return {
      profile: (
        await rows(
          `SELECT e.full_name,e.employee_code,p.name as job FROM users u JOIN employees e ON u.employee_id=e.id JOIN positions p ON p.id=e.position_id WHERE u.id=$1`,
          [user.id],
        )
      )[0],
    }
  if (page === 'payroll/settings')
    return {
      period: /^[0-9]+$/.test(period) ? period : null,
      settings: Object.fromEntries(
        (await rows('SELECT key,value FROM app_settings')).map((r) => [
          r.key,
          r.value,
        ]),
      ),
    }
  if (page === 'employees' || page === 'positions') {
    const positions = await rows(
      `SELECT p.id,p.name,count(e.id)::int AS count FROM positions p
      LEFT JOIN employees e ON e.position_id=p.id AND e.is_active
      WHERE p.is_active OR p.id=(SELECT position_id FROM employees WHERE id=$1)
      GROUP BY p.id ORDER BY p.id`,
      [detail],
    )
    if (page === 'positions') return { positions }
    return {
      positions,
      detail,
      people: await rows(
        `SELECT ${can(user, 'accounts') ? '(SELECT id FROM users WHERE employee_id=e.id) AS account_id,' : ''}e.id,e.employee_code AS code,e.full_name AS name,e.email,e.bank_name AS bank,
      e.bank_account_no AS number,e.bank_account_holder AS holder,e.phone,e.position_id AS position,e.employment_type AS status,
      e.join_date::text AS joined,e.is_active,p.name AS job,
      (SELECT json_object_agg(component_id,amount) FROM employee_components WHERE employee_id=e.id) AS amounts
      FROM employees e JOIN positions p ON p.id=e.position_id WHERE ($1::bigint IS NULL AND NOT ${loginOnly} OR e.id=$1) ORDER BY e.employee_code`,
        [detail],
      ),
      components: await rows(
        'SELECT * FROM salary_components ORDER BY sort_order',
      ),
    }
  }
  if (page !== 'payroll' && page !== 'send') return {}
  const sending = page === 'send'
  const periods = await rows(
    `SELECT id,period_year AS year,period_month AS month,status FROM payroll_periods
    WHERE $1::boolean=false OR status='FINALIZED' OR id=$2 ORDER BY year DESC,month DESC`,
    [sending, /^[0-9]{1,18}$/.test(period) ? period : null],
  )
  const selected = periods.find((p) => p.id === period) || periods[0]
  const people =
    selected && (!sending || selected.status === 'FINALIZED')
      ? await rows(
          `SELECT p.id,p.employee_name AS name,p.position_name AS job,
    gross_total::bigint AS gross,total_deductions AS deductions,net_pay AS net,
    (SELECT json_object_agg(component_id,amount) FROM payroll_items WHERE payroll_id=p.id) AS amounts
    ${
      sending
        ? `,e.email,p.bank_name AS bank,p.bank_account_no AS number,
    coalesce((SELECT status FROM payslip_emails WHERE payroll_id=p.id ORDER BY id DESC LIMIT 1),'READY') AS delivery`
        : ''
    }
    FROM payrolls p ${sending ? 'JOIN employees e ON e.id=p.employee_id' : ''}
    WHERE period_id=$1 ORDER BY p.employee_id`,
          [selected.id],
        )
      : []
  return {
    periods,
    selected: selected || null,
    people,
    staff: (
      await rows('SELECT count(*)::int AS total FROM employees WHERE is_active')
    )[0].total,
    components: await rows(
      'SELECT * FROM salary_components ORDER BY sort_order',
    ),
  }
}
const clean = (v) => String(v ?? '').trim()
async function setAmounts(db, id, amounts, defaults = false) {
  const table = defaults ? 'employee_components' : 'payroll_items'
  const field = defaults ? 'employee_id' : 'payroll_id'
  check(amounts && typeof amounts === 'object' && !Array.isArray(amounts))
  await db.query(`DELETE FROM ${table} WHERE ${field}=$1`, [id])
  for (const [component, value] of Object.entries(amounts)) {
    check(/^\d{1,13}$/.test(String(value)), 'Nominal tidak valid.')
    if (Number(value))
      await db.query(
        `INSERT INTO ${table}(${field},component_id,amount) VALUES ($1,$2,$3)`,
        [id, component, value],
      )
  }
}
async function refresh(db, period) {
  await db.query(
    `UPDATE payrolls p SET gross_total=t.g,total_deductions=t.d,net_pay=t.g-t.d,updated_at=now()
    FROM (SELECT pr.id,coalesce(sum(i.amount) FILTER(WHERE c.type='EARNING'),0) g,
      coalesce(sum(i.amount) FILTER(WHERE c.type='DEDUCTION'),0) d
      FROM payrolls pr LEFT JOIN payroll_items i ON i.payroll_id=pr.id LEFT JOIN salary_components c ON c.id=i.component_id
      WHERE pr.period_id=$1 GROUP BY pr.id) t WHERE p.id=t.id`,
    [period],
  )
}
async function employee(db, b) {
  const email = clean(b.email).toLowerCase()
  check(
    clean(b.name) &&
      clean(b.code) &&
      /^\S+@[^@\s]+\.[^@\s]+$/.test(email) &&
      clean(b.position),
    'Lengkapi nama, kode, email, dan jabatan.',
  )
  check(!b.number || /^\d+$/.test(b.number), 'Nomor rekening tidak valid.')
  const args = [
    clean(b.code),
    clean(b.name),
    b.position,
    b.status,
    email,
    b.bank || null,
    b.number || null,
    b.holder || b.name,
    b.phone || null,
    b.joined || null,
    b.is_active !== false,
  ]
  const result = b.id
    ? await db.query(
        `UPDATE employees SET employee_code=$1,full_name=$2,position_id=$3,employment_type=$4,
    email=$5,bank_name=$6,bank_account_no=$7,bank_account_holder=$8,phone=$9,join_date=$10,is_active=$11,updated_at=now() WHERE id=$12 RETURNING id`,
        [...args, b.id],
      )
    : await db.query(
        `INSERT INTO employees(employee_code,full_name,position_id,employment_type,email,bank_name,bank_account_no,
      bank_account_holder,phone,join_date,is_active) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING id`,
        args,
      )
  check(result.rowCount)
  const id = result.rows[0].id
  if (b.amounts) await setAmounts(db, id, b.amounts, true)
  return id
}
export async function mutate(db, user, action, b) {
  let id
  switch (action) {
    case 'position': {
      const name = clean(b.name)
      check(name)
      const result = b.id
        ? await db.query(
            'UPDATE positions SET name=$1 WHERE id=$2 RETURNING id',
            [name, b.id],
          )
        : await db.query(
            'INSERT INTO positions(name) VALUES ($1) RETURNING id',
            [name],
          )
      check(result.rowCount)
      id = result.rows[0].id
      break
    }
    case 'employee':
      id = await employee(db, b)
      break
    case 'import': {
      check(
        Array.isArray(b.people) &&
          b.people.length > 0 &&
          b.people.length <= 500,
        'Maksimal 500 karyawan.',
      )
      for (const item of b.people) {
        check(!item.id)
        await employee(db, item)
      }
      break
    }
    case 'settings':
      for (const key of [
        'clinic_name',
        'slip_signer_name',
        'slip_signer_title',
        'email_subject',
        'email_body',
      ]) {
        check(clean(b[key]))
        await db.query('UPDATE app_settings SET value=$1 WHERE key=$2', [
          clean(b[key]),
          key,
        ])
      }
      break
    case 'period': {
      const {
        rows: [period],
      } = await db.query(
        'INSERT INTO payroll_periods(period_month,period_year) VALUES ($1,$2) RETURNING id',
        [b.month, b.year],
      )
      id = period.id
      const created = await db.query(
        `INSERT INTO payrolls(period_id,employee_id,employee_name,position_name,bank_name,bank_account_no)
        SELECT $1,e.id,e.full_name,p.name,e.bank_name,e.bank_account_no FROM employees e JOIN positions p ON e.position_id=p.id WHERE e.is_active`,
        [id],
      )
      check(created.rowCount, 'Tambah karyawan aktif terlebih dahulu.')
      const prev =
        b.copy &&
        (
          await db.query(
            'SELECT id FROM payroll_periods WHERE period_year*12+period_month=$1::int*12+$2::int-1',
            [b.year, b.month],
          )
        ).rows[0]
      if (b.copy)
        check(
          prev,
          'Periode sebelumnya belum ada. Hapus centang untuk menggunakan komponen standar.',
        )
      await db.query(
        `INSERT INTO payroll_items(payroll_id,component_id,amount)
        SELECT p.id,c.component_id,c.amount FROM payrolls p JOIN employee_components c ON c.employee_id=p.employee_id
        WHERE p.period_id=$1 AND NOT EXISTS(SELECT 1 FROM payrolls prior WHERE prior.employee_id=p.employee_id AND prior.period_id=$2)`,
        [id, prev?.id || null],
      )
      if (prev)
        await db.query(
          `INSERT INTO payroll_items(payroll_id,component_id,amount)
        SELECT p.id,i.component_id,i.amount FROM payrolls p JOIN payrolls prior ON prior.employee_id=p.employee_id
        JOIN payroll_items i ON i.payroll_id=prior.id WHERE p.period_id=$1 AND prior.period_id=$2`,
          [id, prev.id],
        )
      await refresh(db, id)
      break
    }
    case 'amounts':
    case 'finalize': {
      const {
        rows: [period],
      } = await db.query(
        'SELECT status FROM payroll_periods WHERE id=$1 FOR UPDATE',
        [b.period],
      )
      check(period?.status === 'DRAFT', 'Periode tidak dapat diubah.', 409)
      if (action === 'amounts') {
        check(
          (
            await db.query(
              'SELECT id FROM payrolls WHERE id=$1 AND period_id=$2',
              [b.id, b.period],
            )
          ).rowCount,
        )
        id = b.id
        await setAmounts(db, id, b.amounts)
      }
      await refresh(db, b.period)
      if (action === 'finalize') {
        id = b.period
        const {
          rows: [valid],
        } = await db.query(
          'SELECT bool_and(net_pay>=0 AND gross_total>0) AS ok FROM payrolls WHERE period_id=$1',
          [id],
        )
        check(valid.ok, 'Periksa gaji kosong atau negatif.')
        await db.query(
          "UPDATE payroll_periods SET status='FINALIZED', finalized_by=$1,finalized_at=now() WHERE id=$2",
          [user.id, id],
        )
      }
      break
    }
    default:
      check(false, 'Akses ditolak.', 403)
  }
  await audit(db, user.id, action.toUpperCase(), action, id || null)
  return { id }
}
