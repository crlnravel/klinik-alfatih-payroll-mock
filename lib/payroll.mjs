import { audit, check } from './db.mjs'
import { authorize, can, removeAccount } from './auth.mjs'

export const pages = {
  accounts: 'accounts',
  'accounts/activity': 'accounts',
  employees: 'directory',
  positions: 'directory',
  payroll: 'payroll',
  'payroll/history': 'payroll',
  'payroll/recap': 'payroll',
  'payroll/settings': 'settings',
  settings: 'password',
  'accounts/roles': 'accounts',
}
// Records that migration 003 created only so an existing login has an employee.
export const loginOnly = `(NOT e.is_active AND coalesce(e.notes,'') LIKE 'Migrasi akun.%')`
// Months are counted as year*12+month-1, in clinic time.
const thisMonth = async (db) =>
  (
    await db.query(
      `SELECT (extract(year FROM now() AT TIME ZONE 'Asia/Jakarta')*12+extract(month FROM now() AT TIME ZONE 'Asia/Jakarta')-1)::int AS i`,
    )
  ).rows[0].i
const monthOf = (i) => ({
  i,
  year: Math.floor(i / 12),
  month: (i % 12) + 1,
  key: Math.floor(i / 12) + '-' + String((i % 12) + 1).padStart(2, '0'),
})
// What one month pays: the fixed amounts on each employee, plus that month's own.
// $1 is the year, $2 the month.
const amountsFor = `(SELECT ec.employee_id,ec.component_id,ec.amount FROM employee_components ec
  JOIN salary_components f ON f.id=ec.component_id AND NOT f.monthly
  UNION ALL SELECT employee_id,component_id,amount FROM monthly_amounts WHERE period_year=$1 AND period_month=$2)`
// A month that isn't finalized is read straight from the employee records.
const current = (
  contacts,
) => `SELECT e.id,e.id AS employee,e.full_name AS name,p.name AS job,
  coalesce(sum(c.amount) FILTER(WHERE s.type='EARNING'),0)::bigint AS gross,
  coalesce(sum(c.amount) FILTER(WHERE s.type='DEDUCTION'),0)::bigint AS deductions,
  (coalesce(sum(c.amount) FILTER(WHERE s.type='EARNING'),0)-coalesce(sum(c.amount) FILTER(WHERE s.type='DEDUCTION'),0))::bigint AS net,
  json_object_agg(c.component_id,c.amount) FILTER(WHERE c.component_id IS NOT NULL) AS amounts
  ${contacts ? ',e.email,e.bank_name AS bank,e.bank_account_no AS number' : ''}
  FROM employees e JOIN positions p ON p.id=e.position_id
  LEFT JOIN ${amountsFor} c ON c.employee_id=e.id LEFT JOIN salary_components s ON s.id=c.component_id
  WHERE e.is_active GROUP BY e.id,p.name ORDER BY e.id`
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
    const actor = `coalesce(u.name,a.actor_name)`,
      target = `coalesce(t.name,a.target_name)`
    const from = ` FROM audit_logs a LEFT JOIN users u ON u.id=a.user_id LEFT JOIN users t ON a.entity_type='user' AND t.id=a.entity_id
      WHERE a.entity_type IN ('user','role') AND (cardinality($1::text[])=0 OR a.action=ANY($1)) AND strpos(lower(concat_ws(' ',${actor},${target})),lower($2))>0`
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
        ${actor} AS actor, CASE WHEN a.entity_type='role' THEN coalesce(a.new_values,a.old_values)->>'name'
          WHEN a.user_id IS DISTINCT FROM a.entity_id AND ${target} IS DISTINCT FROM ${actor} THEN ${target} END AS target` +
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
          `SELECT e.id,e.full_name,e.employee_code,p.name as job FROM users u JOIN employees e ON u.employee_id=e.id JOIN positions p ON p.id=e.position_id WHERE u.id=$1`,
          [user.id],
        )
      )[0],
    }
  const components = () =>
    rows('SELECT * FROM salary_components ORDER BY sort_order')
  const settings = async () =>
    Object.fromEntries(
      (await rows('SELECT key,value FROM app_settings')).map((r) => [
        r.key,
        r.value,
      ]),
    )
  if (page === 'payroll/settings') {
    const today = monthOf(await thisMonth(db))
    return {
      settings: await settings(),
      components: await components(),
      sample: (await rows(current(true), [today.year, today.month]))[0] || null,
      today,
    }
  }
  if (page === 'employees' || page === 'positions') {
    const positions = await rows(
      `SELECT p.id,p.name,count(e.id) FILTER(WHERE e.is_active)::int AS count,count(e.id)::int AS used
      FROM positions p LEFT JOIN employees e ON e.position_id=p.id
      WHERE p.is_active OR p.id=(SELECT position_id FROM employees WHERE id=$1)
      GROUP BY p.id ORDER BY p.id`,
      [detail],
    )
    if (page === 'positions') return { positions }
    const account = can(user, 'accounts')
      ? `(SELECT id FROM users WHERE employee_id=e.id) AS account_id,(SELECT email FROM users WHERE employee_id=e.id) AS account_email,`
      : ''
    return {
      positions,
      detail,
      people: await rows(
        `SELECT ${account}EXISTS(SELECT 1 FROM users WHERE employee_id=e.id) AS has_account,
      (e.id=(SELECT employee_id FROM users WHERE id=$2)) AS own,
      e.id,e.employee_code AS code,e.full_name AS name,e.email,e.bank_name AS bank,
      e.bank_account_no AS number,e.bank_account_holder AS holder,e.phone,e.position_id AS position,e.employment_type AS status,
      e.join_date::text AS joined,e.is_active,p.name AS job,
      (SELECT json_object_agg(component_id,amount) FROM employee_components WHERE employee_id=e.id) AS amounts
      FROM employees e JOIN positions p ON p.id=e.position_id WHERE NOT ${loginOnly} OR e.id=$1 ORDER BY e.employee_code`,
        [detail, user.id],
      ),
      components: await components(),
    }
  }
  if (page === 'payroll/recap') {
    const years = (
      await rows(
        `SELECT DISTINCT period_year AS year FROM payroll_periods WHERE status='FINALIZED' ORDER BY 1 DESC`,
      )
    ).map((r) => r.year)
    const year = years.find((y) => String(y) === query.year) || years[0] || null
    return {
      years,
      year,
      components: await components(),
      // Bank details stay out: the recap is open to everyone who reads payroll.
      slips: await rows(
        `SELECT p.employee_id AS employee,e.employee_code AS code,p.employee_name AS name,p.position_name AS job,
        t.period_month AS month,p.gross_total AS gross,p.total_deductions AS deductions,p.net_pay AS net,
        (SELECT json_object_agg(component_id,amount) FROM payroll_items WHERE payroll_id=p.id) AS amounts
        FROM payrolls p JOIN payroll_periods t ON t.id=p.period_id LEFT JOIN employees e ON e.id=p.employee_id
        WHERE t.status='FINALIZED' AND t.period_year=$1 ORDER BY t.period_month,e.employee_code`,
        [year],
      ),
    }
  }
  if (page === 'payroll/history') {
    const list = await rows(
      `SELECT t.period_year*12+t.period_month-1 AS i,count(p.id)::int AS people,
      coalesce(sum(p.gross_total),0)::bigint AS gross,coalesce(sum(p.total_deductions),0)::bigint AS deductions,
      coalesce(sum(p.net_pay),0)::bigint AS net,
      count(p.id) FILTER(WHERE EXISTS(SELECT 1 FROM payslip_emails m WHERE m.payroll_id=p.id AND m.status='SENT'))::int AS sent
      FROM payroll_periods t LEFT JOIN payrolls p ON p.period_id=t.id
      WHERE t.status='FINALIZED' GROUP BY t.id ORDER BY i DESC`,
    )
    return {
      current: await thisMonth(db),
      history: list.map((r) => ({ ...r, ...monthOf(r.i) })),
    }
  }
  if (page !== 'payroll') return {}
  const now = await thisMonth(db)
  const done = await rows(
    `SELECT id,period_year*12+period_month-1 AS i FROM payroll_periods WHERE status='FINALIZED'`,
  )
  // This month and last month are always open until finalized.
  const periods = [
    ...[now, now - 1]
      .filter((i) => !done.some((p) => p.i === i))
      .map((i) => ({ i, id: null })),
    ...done,
  ]
    .sort((x, y) => y.i - x.i)
    .map((p) => ({ ...monthOf(p.i), id: p.id }))
  // ?pay opens one person's fixed pay, which needs a month still open.
  const pay = typeof query.pay === 'string' ? query.pay : null
  const selected =
    periods.find((p) => p.key === period) ||
    (pay && periods.find((p) => !p.id)) ||
    periods.find((p) => p.key === monthOf(now).key)
  const slips = can(user, 'slips')
  const people = selected.id
    ? await rows(
        `SELECT p.id,p.employee_id AS employee,p.employee_name AS name,p.position_name AS job,
    p.gross_total AS gross,p.total_deductions AS deductions,p.net_pay AS net,
    (SELECT json_object_agg(component_id,amount) FROM payroll_items WHERE payroll_id=p.id) AS amounts
    ${
      slips
        ? `,e.email,p.bank_name AS bank,p.bank_account_no AS number,coalesce((SELECT status FROM payslip_emails WHERE payroll_id=p.id ORDER BY id DESC LIMIT 1),'READY') AS delivery`
        : ''
    }
    FROM payrolls p LEFT JOIN employees e ON e.id=p.employee_id
    WHERE period_id=$1 ORDER BY p.id`,
        [selected.id],
      )
    : await rows(current(slips), [selected.year, selected.month])
  return {
    pay,
    periods,
    selected,
    people,
    components: await components(),
    settings: slips ? await settings() : null,
    mailEnabled: process.env.MAIL_ENABLED === 'true',
  }
}
const clean = (v) => String(v ?? '').trim()
async function setAmounts(db, id, amounts) {
  check(amounts && typeof amounts === 'object' && !Array.isArray(amounts))
  await db.query('DELETE FROM employee_components WHERE employee_id=$1', [id])
  const monthly = new Set(
    (await db.query('SELECT id FROM salary_components WHERE monthly')).rows.map(
      (r) => String(r.id),
    ),
  )
  for (const [component, value] of Object.entries(amounts)) {
    check(
      !monthly.has(component),
      'Lembur dan jasa layanan diisi per bulan di Slip gaji.',
    )
    check(/^\d{1,13}$/.test(String(value)), 'Nominal tidak valid.')
    if (Number(value))
      await db.query(
        'INSERT INTO employee_components(employee_id,component_id,amount) VALUES ($1,$2,$3)',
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
    clean(b.name) && /^\S+@[^@\s]+\.[^@\s]+$/.test(email) && clean(b.position),
    'Lengkapi nama, email, dan jabatan.',
  )
  check(!b.number || /^\d+$/.test(b.number), 'Nomor rekening tidak valid.')
  // The employee number is ours, so a new person gets the next one by itself.
  let code = clean(b.code)
  if (!b.id && !code) {
    await db.query('SELECT pg_advisory_xact_lock(412673)')
    const {
      rows: [next],
    } = await db.query(
      "SELECT coalesce(max(substring(employee_code from '^KAF-([0-9]+)$')::numeric),0)+1 AS n FROM employees",
    )
    code = 'KAF-' + String(next.n).padStart(3, '0')
  }
  const args = [
    code,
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
        `UPDATE employees SET employee_code=coalesce(NULLIF($1,''),employee_code),full_name=$2,position_id=$3,employment_type=$4,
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
  if (b.amounts) await setAmounts(db, id, b.amounts)
  return id
}
// This month or last month, still unfinalized. Held until the transaction ends,
// so an amount can't change while the month is being locked.
async function openMonth(db, key) {
  const now = await thisMonth(db)
  const month = [now, now - 1].map(monthOf).find((m) => m.key === key)
  check(month, 'Periode tidak dapat diubah.', 409)
  await db.query('SELECT pg_advisory_xact_lock(412672)')
  const {
    rows: [period],
  } = await db.query(
    'SELECT id,status FROM payroll_periods WHERE period_year=$1 AND period_month=$2 FOR UPDATE',
    [month.year, month.month],
  )
  check(period?.status !== 'FINALIZED', 'Periode sudah final.', 409)
  return { ...month, period }
}
// Replaces one employee's monthly amounts for one open month.
async function adjust(db, b) {
  const { year, month } = await openMonth(db, b.period)
  check(
    (
      await db.query('SELECT id FROM employees WHERE id=$1 AND is_active', [
        b.id,
      ])
    ).rowCount,
    'Karyawan tidak ditemukan.',
    404,
  )
  check(b.amounts && typeof b.amounts === 'object' && !Array.isArray(b.amounts))
  const allowed = new Set(
    (await db.query('SELECT id FROM salary_components WHERE monthly')).rows.map(
      (r) => String(r.id),
    ),
  )
  const args = [year, month, b.id]
  await db.query(
    'DELETE FROM monthly_amounts WHERE period_year=$1 AND period_month=$2 AND employee_id=$3',
    args,
  )
  for (const [component, value] of Object.entries(b.amounts)) {
    check(
      allowed.has(component) && /^\d{1,13}$/.test(String(value)),
      'Nominal tidak valid.',
    )
    if (Number(value))
      await db.query('INSERT INTO monthly_amounts VALUES ($1,$2,$3,$4,$5)', [
        ...args,
        component,
        value,
      ])
  }
  return b.id
}
// Freezes the month from the employee records, then locks it.
async function finalize(db, user, b) {
  const month = await openMonth(db, b.period)
  let period = month.period
  if (period)
    await db.query('DELETE FROM payrolls WHERE period_id=$1', [period.id])
  else
    period = (
      await db.query(
        'INSERT INTO payroll_periods(period_year,period_month) VALUES ($1,$2) RETURNING id',
        [month.year, month.month],
      )
    ).rows[0]
  await db.query(
    `INSERT INTO payrolls(period_id,employee_id,employee_name,position_name,bank_name,bank_account_no)
    SELECT $1,e.id,e.full_name,p.name,e.bank_name,e.bank_account_no FROM employees e JOIN positions p ON e.position_id=p.id
    WHERE e.is_active ORDER BY e.id`,
    [period.id],
  )
  await db.query(
    `INSERT INTO payroll_items(payroll_id,component_id,amount)
    SELECT p.id,c.component_id,c.amount FROM payrolls p JOIN ${amountsFor} c ON c.employee_id=p.employee_id WHERE p.period_id=$3`,
    [month.year, month.month, period.id],
  )
  await refresh(db, period.id)
  const {
    rows: [sum],
  } = await db.query(
    `SELECT count(*)::int AS count,coalesce(sum(net_pay),0)::bigint AS net,
    string_agg(employee_name,', ') FILTER(WHERE net_pay<0 OR gross_total<=0) AS unfilled
    FROM payrolls WHERE period_id=$1`,
    [period.id],
  )
  check(sum.count, 'Belum ada karyawan aktif.')
  check(!sum.unfilled, 'Periksa gaji: ' + sum.unfilled + '.')
  // What was confirmed on screen must be what gets locked.
  check(
    sum.count === b.count && Number(sum.net) === b.net,
    'Data gaji berubah. Muat ulang halaman.',
    409,
  )
  await db.query(
    "UPDATE payroll_periods SET status='FINALIZED',finalized_by=$1,finalized_at=now() WHERE id=$2",
    [user.id, period.id],
  )
  return period.id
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
      // Rows that bring their own number go first, so new numbers don't clash.
      for (const item of [...b.people].sort((x, y) => !x.code - !y.code)) {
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
    case 'salary': {
      check(
        (
          await db.query(
            'SELECT id FROM employees WHERE id=$1 FOR NO KEY UPDATE',
            [b.id],
          )
        ).rowCount,
        'Karyawan tidak ditemukan.',
        404,
      )
      id = b.id
      await setAmounts(db, id, b.amounts)
      break
    }
    case 'adjust': {
      id = await adjust(db, b)
      break
    }
    case 'finalize': {
      id = await finalize(db, user, b)
      break
    }
    case 'position-delete': {
      check(
        !(
          await db.query(
            'SELECT 1 FROM employees WHERE position_id=$1 LIMIT 1',
            [b.id],
          )
        ).rowCount,
        'Jabatan masih dipakai karyawan.',
        409,
      )
      const result = await db.query(
        'DELETE FROM positions WHERE id=$1 AND is_active RETURNING id,name',
        [b.id],
      )
      check(result.rowCount, 'Jabatan tidak ditemukan.', 404)
      await audit(db, user.id, 'DELETE', 'position', b.id, result.rows[0])
      return
    }
    case 'employee-delete': {
      const {
        rows: [person],
      } = await db.query(
        `SELECT e.id,e.employee_code,e.full_name,(SELECT id FROM users WHERE employee_id=e.id) AS account
        FROM employees e WHERE e.id=$1 FOR UPDATE OF e`,
        [b.id],
      )
      check(person, 'Karyawan tidak ditemukan.', 404)
      if (person.account) {
        check(
          can(user, 'accounts'),
          'Karyawan ini punya akun. Hanya Super Admin yang bisa menghapusnya.',
          403,
        )
        await removeAccount(db, user, person.account)
      }
      await db.query(
        `UPDATE payslip_emails SET status='FAILED',error_message='Karyawan dihapus'
        WHERE status='QUEUED' AND payroll_id IN (SELECT id FROM payrolls WHERE employee_id=$1)`,
        [person.id],
      )
      await db.query('DELETE FROM employees WHERE id=$1', [person.id])
      await audit(db, user.id, 'DELETE', 'employee', person.id, person)
      return
    }
    default:
      check(false, 'Akses ditolak.', 403)
  }
  await audit(db, user.id, action.toUpperCase(), action, id || null)
  return { id }
}
