import { audit, check } from './db.mjs'
export async function queue(db, actor, b) {
  check(
    process.env.MAIL_ENABLED === 'true',
    'Pengiriman belum diaktifkan. Konfigurasikan SMTP untuk mengaktifkannya.',
    409,
  )
  const {
    rows: [period],
  } = await db.query(
    "SELECT * FROM payroll_periods WHERE id=$1 AND status='FINALIZED' FOR UPDATE",
    [b.period],
  )
  check(period, 'Periode belum final.')
  const result = await db.query(
    `INSERT INTO payslip_emails(payroll_id,recipient_email,subject,status,sent_by)
    SELECT p.id,e.email,replace(replace(replace(s.value,'{{nama}}',p.employee_name),'{{bulan}}',$4),'{{tahun}}',$5),'QUEUED',$2
    FROM payrolls p JOIN employees e ON e.id=p.employee_id JOIN app_settings s ON s.key='email_subject'
    WHERE p.period_id=$1 AND ($3::bigint IS NULL OR p.id=$3)
      AND NOT EXISTS (SELECT 1 FROM payslip_emails m WHERE m.payroll_id=p.id AND
          (m.status='QUEUED' OR ($3 IS NULL AND m.status='SENT')))`,
    [
      period.id,
      actor.id,
      b.id || null,
      new Date(2020, period.period_month - 1, 1).toLocaleString('id-ID', {
        month: 'long',
      }),
      period.period_year,
    ],
  )
  check(result.rowCount, 'Tidak ada slip yang siap dikirim.', 409)
  await audit(db, actor.id, 'QUEUE', 'period', period.id)
  return { count: result.rowCount }
}
