import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { setTimeout as wait } from 'node:timers/promises'
import pg from 'pg'
import argon2 from 'argon2'

test('RBAC with HTTP and isolated PostgreSQL tables', async (t) => {
  assert(process.env.DATABASE_URL, 'Set DATABASE_URL to a local test database')
  const schema = 'test_' + randomBytes(8).toString('hex')
  const url = new URL(process.env.DATABASE_URL)
  assert(['127.0.0.1', 'localhost'].includes(url.hostname))
  const sql = new pg.Client({ connectionString: url.toString() })
  await sql.connect()
  await sql.query('CREATE SCHEMA ' + schema)
  t.after(async () => {
    await sql.query('DROP SCHEMA ' + schema + ' CASCADE')
    await sql.end()
  })
  await sql.query('SET search_path TO ' + schema)
  for (const file of [
    'schema',
    '002_access',
    'seed_dummy',
    '003_employee_accounts',
    '004_roles',
    '005_deletion',
    '006_monthly',
  ])
    await sql.query(await readFile('db/' + file + '.sql', 'utf8'))
  const password = randomBytes(16).toString('hex')
  await sql.query('UPDATE users SET password_hash=$1', [
    await argon2.hash(password),
  ])
  url.searchParams.set('options', '-c search_path=' + schema)
  const port = String(35000 + Math.floor(Math.random() * 5000))
  const origin = 'http://127.0.0.1:' + port
  const child = spawn(
    process.execPath,
    ['node_modules/next/dist/bin/next', 'start', '-H', '127.0.0.1', '-p', port],
    {
      env: {
        ...process.env,
        DATABASE_URL: url.toString(),
        APP_ORIGIN: origin,
        MAIL_ENABLED: 'false',
      },
      stdio: 'inherit',
    },
  )
  t.after(async () => {
    if (child.exitCode === null) {
      child.kill()
      await once(child, 'exit')
    }
  })
  function send(action, body = {}, cookie = '', source = origin) {
    return fetch(origin + '/api/' + action, {
      method: 'POST',
      headers: { origin: source, cookie, 'content-type': 'application/json' },
      body: JSON.stringify(body),
    })
  }
  const get = (path, cookie = '') =>
    fetch(origin + path, { headers: { cookie }, redirect: 'manual' })
  for (let i = 0; i < 80; i++) {
    try {
      if ((await get('/login')).ok) break
    } catch {}
    await wait(120)
  }
  async function login(email, passwordValue = password) {
    const r = await send('login', { email, password: passwordValue })
    assert.equal(r.status, 200, 'login ' + email)
    assert.match(r.headers.get('set-cookie'), /HttpOnly/i)
    return r.headers.get('set-cookie').split(';')[0]
  }
  const owner = await login('admin@example.com')
  const user = (role, name) => ({
    name,
    employee_id: { viewer: '1', manager: '2', second: '3' }[name] || '4',
    email: name + '@example.com',
    password,
    role,
    active: true,
  })
  const viewer = user('VIEWER', 'viewer'),
    admin = user('ADMIN', 'manager'),
    other = user('SUPER_ADMIN', 'second')
  for (const person of [viewer, admin, other]) {
    assert.equal((await send('accounts', person, owner)).status, 200)
    person.id = (
      await sql.query('SELECT id FROM users WHERE email=$1', [person.email])
    ).rows[0].id
    delete person.password
  }
  await t.test(
    'every account has a unique employee and details are private',
    async () => {
      const candidate = user('ADMIN', 'new')
      for (const [employee_id, expected] of [
        [null, 400],
        ['99999', 400],
        ['1', 409],
      ])
        assert.equal(
          (await send('accounts', { ...candidate, employee_id }, owner)).status,
          expected,
        )
      assert.equal(
        (await sql.query('select count(*) from employees where is_active'))
          .rows[0].count,
        '26',
      )
      await assert.rejects(
        sql.query('update users set employee_id=null where id=1'),
        { code: '23502' },
      )
      await assert.rejects(
        sql.query('update users set employee_id=1 where id=1'),
        { code: '23505' },
      )
      assert.match(
        await (await get('/accounts/' + viewer.id, owner)).text(),
        /KAF-001/,
      )
      assert.equal((await get('/accounts/99999', owner)).status, 404)
    },
  )
  const view = await login(viewer.email),
    manage = await login(admin.email)
  await t.test(
    'custom roles enforce granular access, protected permissions and session expiry',
    async () => {
      const change = (body, cookie = owner) =>
        send('roles', { changes: [body] }, cookie)
      for (const cookie of [manage, view]) {
        assert.match(
          await (await get('/accounts/roles', cookie)).text(),
          /Akses ditolak/,
        )
        assert.equal(
          (await change({ name: 'No', permissions: [] }, cookie)).status,
          403,
        )
      }
      assert.match(
        await (await get('/accounts/roles', owner)).text(),
        /Tambah peran/,
      )
      for (const permissions of [
        ['accounts'],
        ['schema'],
        ['write'],
        ['slips'],
      ])
        assert.equal(
          (await change({ name: 'Invalid', permissions })).status,
          400,
        )
      assert.equal(
        (await change({ code: 'SUPER_ADMIN', revision: 1, permissions: [] }))
          .status,
        400,
      )
      assert.equal(
        (await change({ name: 'Operator', permissions: ['payroll', 'slips'] }))
          .status,
        200,
      )
      const { code } = (
        await sql.query("select code from access_roles where name='Operator'")
      ).rows[0]
      const operator = { ...user(code, 'operator'), employee_id: '6' }
      assert.equal((await send('accounts', operator, owner)).status, 200)
      const session = await login(operator.email)
      assert.equal((await send('finalize', {}, session)).status, 403)
      assert.match(await (await get('/payroll', session)).text(), /Slip gaji/)
      assert.equal(
        (await change({ code, revision: 1, permissions: ['directory'] }))
          .status,
        200,
      )
      assert.equal(
        (await change({ code, revision: 1, permissions: ['payroll'] })).status,
        409,
      )
      assert.equal((await get('/payroll', session)).status, 307)
      const fresh = await login(operator.email)
      assert.match(await (await get('/payroll', fresh)).text(), /Akses ditolak/)
      assert.match(
        await (await get('/employees', fresh)).text(),
        /Tambah karyawan/,
      )
      assert.match(
        await (
          await get('/accounts/activity?action=ROLE_UPDATE', owner)
        ).text(),
        /Operator/,
      )
    },
  )
  await t.test(
    'deletion requires an unused role, current revision and owner access',
    async () => {
      const remove = (code, revision = 1, cookie = owner) =>
        send('roles', { remove: { code, revision } }, cookie)
      assert.equal((await remove('SUPER_ADMIN')).status, 400)
      assert.equal((await remove('ADMIN')).status, 409)
      await sql.query(
        "UPDATE users SET is_active=false WHERE email='operator@example.com'",
      )
      const operator = (
        await sql.query("SELECT code FROM access_roles WHERE name='Operator'")
      ).rows[0]
      assert.equal((await remove(operator.code, 2)).status, 409)
      await sql.query(
        "INSERT INTO access_roles VALUES ('UNUSED','Unused','{}',1)",
      )
      assert.equal((await remove('UNUSED', 1, manage)).status, 403)
      assert.equal((await remove('UNUSED', 2)).status, 409)
      assert.equal((await remove('UNUSED')).status, 200)
      assert.equal(
        (await sql.query("SELECT * FROM access_roles WHERE code='UNUSED'"))
          .rowCount,
        0,
      )
      assert.match(
        await (
          await get('/accounts/activity?action=ROLE_DELETE', owner)
        ).text(),
        /Unused/,
      )
    },
  )
  await t.test(
    'employee details link to the authorized account only',
    async () => {
      const detail = await (await get('/employees/1', owner)).text()
      assert.match(detail, new RegExp('/accounts/' + viewer.id))
      assert.match(detail, /tab=gaji/)
      assert.match(detail, /Hapus karyawan/)
      assert.doesNotMatch(detail, /Pratinjau/)
      const salary = await (await get('/employees/1?tab=gaji', owner)).text()
      assert.match(salary, /Pendapatan/)
      assert.doesNotMatch(salary, /Rekening bank/)
      assert.match(salary, /name="component-1"/)
      // Lembur is entered per month on Slip gaji, not on the employee.
      assert.doesNotMatch(salary, /name="component-4"/)
      assert.match(detail, /Jejak navigasi/)
      assert.match(detail, /Identitas dan kontak/)
      assert.match(detail, /Kepegawaian/)
      assert.match(detail, /Rekening bank/)
      assert.match(
        await (await get('/accounts/' + viewer.id, owner)).text(),
        /Karyawan terhubung/,
      )
      assert.doesNotMatch(detail, /KAF-002|ayu.lestari@/)
      assert.match(
        await (await get('/accounts/' + viewer.id, owner)).text(),
        /employees\/1/,
      )
      assert.match(await (await get('/employees/4', owner)).text(), /Buat akun/)
      assert.doesNotMatch(
        await (await get('/employees/1', manage)).text(),
        /account_id|Buat akun|accounts\//,
      )
      assert.match(
        await (await get('/employees/1', view)).text(),
        /Akses ditolak/,
      )
      assert.equal((await get('/employees/999999', owner)).status, 404)
    },
  )
  await t.test(
    'account activity is separate and restricted to owners',
    async () => {
      assert.equal((await get('/accounts/activity')).status, 307)
      for (const [cookie, other] of [
        [view, admin.id],
        [manage, viewer.id],
      ]) {
        assert.match(
          await (await get('/accounts/' + other, cookie)).text(),
          /Akses ditolak/,
        )
        const html = await (await get('/accounts/activity', cookie)).text()
        assert.match(html, /Akses ditolak/)
        assert.doesNotMatch(html, /CREATE|manager@example/)
      }
      assert.match(
        await (await get('/accounts/activity', owner)).text(),
        /Akun dibuat/,
      )
      assert.doesNotMatch(
        await (await get('/accounts', owner)).text(),
        /Akun dibuat|CREATE/,
      )
    },
  )
  await t.test(
    'profile and operational settings are separate, logs are paginated',
    async () => {
      for (const cookie of [owner, manage, view]) {
        const profile = await (await get('/settings', cookie)).text()
        assert.match(profile, /Ganti kata sandi/)
        assert.doesNotMatch(profile, /email_body|Subjek email/)
      }
      assert.match(
        await (await get('/payroll/settings', view)).text(),
        /Akses ditolak/,
      )
      await sql.query(
        "insert into audit_logs(user_id,action,entity_type,entity_id) select 1,'LOGIN','user',1 from generate_series(1,105)",
      )
      const last = await (
        await get('/accounts/activity?action=LOGIN&page=11', owner)
      ).text()
      assert.match(last, /101/)
      assert.match(last, /Sebelumnya/)
      assert.match(
        await (
          await get('/accounts/activity?q=manager&action=CREATE', owner)
        ).text(),
        /Akun dibuat/,
      )
    },
  )
  await t.test('anonymous and wrong origin', async () => {
    assert.equal((await get('/accounts')).status, 307)
    assert.equal((await send('position', { name: 'Any' })).status, 401)
    const elsewhere = await send(
      'position',
      { name: 'Any' },
      owner,
      'https://other.invalid',
    )
    assert.equal(elsewhere.status, 403)
    // The message names the address that does work.
    assert((await elsewhere.json()).error.includes(origin))
    assert.equal((await get('/schema')).status, 401)
    assert.equal(
      (await send('login', { email: admin.email, password: 'wrong' })).status,
      401,
    )
  })
  await t.test(
    'payroll reader cannot see contact details or write',
    async () => {
      const page = await (await get('/payroll', view)).text()
      assert.match(page, /Budi Santoso/)
      assert.doesNotMatch(
        page,
        /00987654|budi.santoso@|bank_account|Finalisasi|Tambah akun/,
      )
      for (const action of [
        'accounts',
        'employee',
        'import',
        'position',
        'position-delete',
        'employee-delete',
        'account-delete',
        'salary',
        'adjust',
        'settings',
        'finalize',
        'send',
      ])
        assert.equal((await send(action, {}, view)).status, 403, action)
      for (const path of [
        '/employees',
        '/accounts',
        '/payroll/history',
        '/positions',
        '/payroll/settings',
        '/assets/sample.js',
        '/boards/employees.html',
        '/db/seed_dummy.sql',
      ])
        assert.doesNotMatch(
          await (await get(path, view)).text(),
          /00987654|budi.santoso@|manager@example|Tambah akun/,
        )
      assert.equal((await get('/schema', view)).status, 403)
    },
  )
  await t.test(
    'operational admins can process a period but cannot change accounts',
    async () => {
      assert.equal(
        (await send('accounts', { ...admin, role: 'SUPER_ADMIN' }, manage))
          .status,
        403,
      )
      assert.equal((await get('/schema', manage)).status, 403)
      assert.equal((await get('/schema', owner)).status, 200)
      const {
        rows: [now],
      } = await sql.query(
        `SELECT extract(year FROM now() AT TIME ZONE 'Asia/Jakarta')::int AS year,extract(month FROM now() AT TIME ZONE 'Asia/Jakarta')::int AS month`,
      )
      const key = now.year + '-' + String(now.month).padStart(2, '0')
      // The seed may already hold this month; start it from a clean slate.
      const same = `SELECT id FROM payroll_periods WHERE period_year=${now.year} AND period_month=${now.month}`
      await sql.query(
        `DELETE FROM payslip_emails WHERE payroll_id IN (SELECT id FROM payrolls WHERE period_id IN (${same}))`,
      )
      await sql.query(`DELETE FROM payrolls WHERE period_id IN (${same})`)
      await sql.query(`DELETE FROM payroll_periods WHERE id IN (${same})`)
      const totals = async () =>
        (
          await sql.query(
            `SELECT count(DISTINCT e.id)::int AS count,sum(CASE WHEN s.type='EARNING' THEN c.amount ELSE -c.amount END)::int AS net
            FROM employees e LEFT JOIN (
              SELECT employee_id,component_id,amount FROM employee_components
              UNION ALL SELECT employee_id,component_id,amount FROM monthly_amounts
              WHERE period_year=${now.year} AND period_month=${now.month}
            ) c ON c.employee_id=e.id
            LEFT JOIN salary_components s ON s.id=c.component_id WHERE e.is_active`,
          )
        ).rows[0]
      const open = await (await get('/payroll', manage)).text()
      assert.match(open, /Belum final/)
      const amountsFrom = async (query) =>
        Object.fromEntries(
          (await sql.query(query)).rows.map((r) => [
            r.component_id,
            String(r.amount),
          ]),
        )
      const fixed = await amountsFrom(
        'SELECT component_id,amount FROM employee_components WHERE employee_id=2',
      )
      const extra = await amountsFrom(
        `SELECT component_id,amount FROM monthly_amounts WHERE employee_id=2 AND period_year=${now.year} AND period_month=${now.month}`,
      )
      const salary = (amounts) => send('salary', { id: '2', amounts }, manage)
      const adjust = (amounts, period = key) =>
        send('adjust', { period, id: '2', amounts }, manage)
      assert.equal((await salary({})).status, 200)
      assert.equal((await adjust({})).status, 200)
      const blocked = await send(
        'finalize',
        { period: key, ...(await totals()) },
        manage,
      )
      assert.equal(blocked.status, 400)
      assert.match((await blocked.json()).error, /Periksa gaji: /)
      assert.equal((await salary(fixed)).status, 200)
      // Each kind of amount is accepted only in its own place.
      assert.equal((await salary({ 4: '1000' })).status, 400)
      assert.equal((await adjust({ 1: '1000' })).status, 400)
      assert.equal((await adjust({ 4: '-1' })).status, 400)
      assert.equal((await adjust({}, '2020-01')).status, 409)
      assert.equal((await adjust({ ...extra, 4: '125000' })).status, 200)
      // Another month's lembur never reaches this month.
      const before = new Date(Date.UTC(now.year, now.month - 2))
      await sql.query(
        `INSERT INTO monthly_amounts VALUES ($1,$2,2,4,9000000)
        ON CONFLICT (period_year,period_month,employee_id,component_id) DO UPDATE SET amount=9000000`,
        [before.getUTCFullYear(), before.getUTCMonth() + 1],
      )
      const expected = await totals()
      assert.equal(expected.count, 26)
      const finalize = (body) => send('finalize', body, manage)
      assert.equal(
        (await finalize({ period: key, count: 26, net: 1 })).status,
        409,
      )
      assert.equal(
        (await finalize({ period: '2020-01', ...expected })).status,
        409,
      )
      assert.equal(
        (await finalize({ period: key, ...expected, send: true })).status,
        200,
      )
      assert.equal((await finalize({ period: key, ...expected })).status, 409)
      assert.equal((await adjust({ 4: '1' })).status, 409)
      assert.equal(
        (
          await sql.query(
            `SELECT i.amount::int AS amount FROM payroll_items i JOIN payrolls p ON p.id=i.payroll_id
            JOIN payroll_periods t ON t.id=p.period_id
            WHERE p.employee_id=2 AND i.component_id=4 AND t.id IN (${same})`,
          )
        ).rows[0].amount,
        125000,
      )
      const {
        rows: [locked],
      } = await sql.query(
        `SELECT t.id,t.status,count(p.id)::int AS count,sum(p.net_pay)::int AS net FROM payroll_periods t
        JOIN payrolls p ON p.period_id=t.id WHERE t.id IN (${same}) GROUP BY t.id`,
      )
      assert.equal(locked.status, 'FINALIZED')
      assert.deepEqual([locked.count, locked.net], [26, expected.net])
      assert.equal(
        (await send('send', { period: locked.id }, manage)).status,
        409,
      )
      assert.match(
        await (await get('/payroll/history', manage)).text(),
        /Ekspor CSV/,
      )
      // The yearly recap is for anyone who reads payroll, without bank details.
      const yearly = await (await get('/payroll/recap', view)).text()
      assert.match(yearly, /Rekap gaji tahunan/)
      assert.match(yearly, /Budi Santoso/)
      assert.doesNotMatch(yearly, /00987654|budi.santoso@/)
      assert.equal(
        (await send('position', { name: 'New job' }, manage)).status,
        200,
      )
      const staff = {
        code: 'KAF-027',
        position: '1',
        name: 'Anita',
        email: 'anita@example.com',
        status: 'PERMANENT',
        number: '001001',
      }
      assert.equal(
        (await send('import', { people: [staff, staff] }, manage)).status,
        409,
      )
      assert.equal((await send('employee', staff, manage)).status, 200)
      // Without a number the next one is given, and an edit keeps it.
      const { code, ...rest } = staff
      const unnumbered = { ...rest, name: 'Next', email: 'next@example.com' }
      const added = await (await send('employee', unnumbered, manage)).json()
      const edited = { ...unnumbered, id: added.id }
      assert.equal((await send('employee', edited, manage)).status, 200)
      assert.equal(
        (
          await sql.query('SELECT employee_code FROM employees WHERE id=$1', [
            added.id,
          ])
        ).rows[0].employee_code,
        'KAF-028',
      )
      assert.match(await (await get('/employees', manage)).text(), /001001/)
    },
  )
  await t.test('redirects and page titles', async () => {
    const to = async (path) => {
      const r = await get(path, owner)
      assert.equal(r.status, 307, path)
      return r.headers.get('location')
    }
    // Your own account is your profile, and there is no menu page.
    assert.equal(await to('/accounts/1'), '/settings')
    assert.equal(await to('/menu'), '/employees')
    assert.match(
      await (await get('/employees', owner)).text(),
      /<title>Daftar karyawan · Klinik Al Fatih<\/title>/,
    )
  })
  await t.test('account validation, settings and expiry', async () => {
    const invalid = { ...viewer, role: 'UNKNOWN' }
    assert.equal((await send('accounts', invalid, owner)).status, 400)
    assert.equal(
      (
        await send(
          'accounts',
          { ...user('ADMIN', 'dupe'), email: viewer.email.toUpperCase() },
          owner,
        )
      ).status,
      409,
    )
    const session = await login(other.email)
    await sql.query(
      "UPDATE sessions SET expires_at=now()-interval '1 minute' WHERE user_id=$1",
      [other.id],
    )
    assert.equal((await get('/payroll', session)).status, 307)
    const payload = {
      clinic_name: 'Clinic',
      slip_signer_name: 'Admin',
      slip_signer_title: 'Director',
      email_body: 'Hello',
      email_subject: 'Slip',
    }
    assert.equal((await send('settings', payload, owner)).status, 200)
    assert.match(
      await (await get('/payroll/settings', owner)).text(),
      /Director/,
    )
  })
  await t.test('deleting keeps history and protects accounts', async () => {
    const temp = { ...user('ADMIN', 'temp'), employee_id: '10' }
    const linked = { ...user('VIEWER', 'linked'), employee_id: '11' }
    for (const person of [temp, linked]) {
      assert.equal((await send('accounts', person, owner)).status, 200)
      person.id = (
        await sql.query('SELECT id FROM users WHERE email=$1', [person.email])
      ).rows[0].id
    }
    const session = await login(temp.email)
    const count = async (query, id) =>
      (await sql.query(query, [id])).rows.length

    const job = await (
      await send('position', { name: 'Temporary' }, owner)
    ).json()
    assert.equal(
      (await send('position-delete', { id: '1' }, owner)).status,
      409,
    )
    assert.equal(
      (await send('position-delete', { id: job.id }, owner)).status,
      200,
    )

    // Without account rights, an employee who has one can't be deleted.
    assert.equal(
      (await send('employee-delete', { id: '11' }, session)).status,
      403,
    )
    assert.equal(
      (await send('account-delete', { id: linked.id }, session)).status,
      403,
    )
    assert.equal(
      (await send('employee-delete', { id: '27' }, owner)).status,
      400,
    )
    assert.equal((await send('account-delete', { id: '1' }, owner)).status, 400)

    assert.equal(
      (await send('account-delete', { id: temp.id }, owner)).status,
      200,
    )
    assert.equal((await get('/payroll', session)).status, 307)
    assert.equal(await count('SELECT 1 FROM employees WHERE id=$1', '10'), 1)
    assert.match(
      await (await get('/accounts/activity?q=temp', owner)).text(),
      /Akun dihapus/,
    )

    const paid = 'SELECT 1 FROM payrolls WHERE employee_name=$1'
    const {
      rows: [person],
    } = await sql.query('SELECT full_name FROM employees WHERE id=11')
    const before = await count(paid, person.full_name)
    assert(before > 0)
    assert.equal(
      (await send('employee-delete', { id: '11' }, owner)).status,
      200,
    )
    assert.equal(await count('SELECT 1 FROM employees WHERE id=$1', '11'), 0)
    assert.equal(await count('SELECT 1 FROM users WHERE id=$1', linked.id), 0)
    assert.equal(await count(paid, person.full_name), before)
  })
  await t.test('session invalidation, account status and reset', async () => {
    assert.equal(
      (await send('accounts', { ...admin, role: 'VIEWER' }, owner)).status,
      200,
    )
    assert.equal(
      (await send('position', { name: 'Forbidden' }, manage)).status,
      401,
    )
    assert.equal(
      (await send('accounts', { ...viewer, active: false }, owner)).status,
      200,
    )
    assert.equal((await get('/payroll', view)).status, 307)
    assert.equal(
      (await send('login', { email: viewer.email, password })).status,
      401,
    )
    const next = randomBytes(14).toString('hex')
    assert.equal(
      (await send('accounts', { ...viewer, password: next }, owner)).status,
      200,
    )
    const changed = await login(viewer.email, next)
    assert.equal(
      (await send('password', { current: next, password }, changed)).status,
      200,
    )
    assert.equal((await get('/payroll', changed)).status, 307)
    const session = await login(viewer.email)
    await send('logout', {}, session)
    assert.equal((await get('/payroll', session)).status, 307)
    assert.doesNotMatch(
      JSON.stringify((await sql.query('SELECT * FROM audit_logs')).rows),
      /argon2|password_hash/,
    )
  })
  await t.test(
    'no self lockout, and reciprocal concurrent deactivation leaves one owner',
    async () => {
      const first = {
        id: '1',
        email: 'admin@example.com',
        name: 'Owner',
        employee_id: '27',
        role: 'SUPER_ADMIN',
        active: false,
      }
      assert.equal((await send('accounts', first, owner)).status, 400)
      const second = await login(other.email)
      const responses = await Promise.all([
        send('accounts', first, second),
        send('accounts', { ...other, active: false }, owner),
      ])
      assert.deepEqual(responses.map((r) => r.status).sort(), [200, 401])
      assert.equal(
        (
          await sql.query(
            "SELECT id FROM users WHERE role='SUPER_ADMIN' AND is_active",
          )
        ).rowCount,
        1,
      )
    },
  )
})
