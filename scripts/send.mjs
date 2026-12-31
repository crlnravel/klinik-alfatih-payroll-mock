// Explicit operator invocation only. Never dispatch the local fixture addresses.
import nodemailer from 'nodemailer'
import { transaction, pool } from '../lib/db.mjs'
import { fill, slipFile } from '../lib/template.mjs'
if (
  process.env.MAIL_ENABLED !== 'true' ||
  !process.env.SMTP_URL?.startsWith('smtps://') ||
  !process.env.MAIL_FROM
)
  throw Error('Configure SMTPS and MAIL_FROM first')
const transport = nodemailer.createTransport(process.env.SMTP_URL)
async function dispatch(db) {
  const {
    rows: [mail],
  } =
    await db.query(`SELECT m.id,m.recipient_email,m.subject,p.id AS payroll,p.employee_name,p.position_name,p.gross_total,p.total_deductions,p.net_pay,
    t.period_month,t.period_year FROM payslip_emails m JOIN payrolls p ON p.id=m.payroll_id JOIN payroll_periods t ON t.id=p.period_id
    WHERE m.status='QUEUED' AND t.status='FINALIZED' ORDER BY m.id LIMIT 1 FOR UPDATE OF m SKIP LOCKED`)
  if (!mail) return false
  const settings = Object.fromEntries(
    (await db.query('SELECT key,value FROM app_settings')).rows.map((r) => [
      r.key,
      r.value,
    ]),
  )
  const body = fill(settings.email_body, {
    name: mail.employee_name,
    month: mail.period_month,
    year: mail.period_year,
  })
  const items = (
    await db.query(
      'SELECT name,type,amount FROM payroll_items i JOIN salary_components s ON i.component_id=s.id WHERE payroll_id=$1 ORDER BY sort_order',
      [mail.payroll],
    )
  ).rows
  const slip = slipFile({
    settings,
    period: { month: mail.period_month, year: mail.period_year },
    name: mail.employee_name,
    job: mail.position_name,
    items,
    gross: mail.gross_total,
    deductions: mail.total_deductions,
    net: mail.net_pay,
  })
  let messageId
  try {
    if (
      !/^[\w.+-]+@[\w.-]+\.[a-z]+$/i.test(mail.recipient_email) ||
      /@example\.com$/i.test(mail.recipient_email)
    )
      throw Error('Recipient blocked')
    const info = await transport.sendMail({
      from: process.env.MAIL_FROM,
      to: mail.recipient_email,
      subject: mail.subject,
      text: body,
      attachments: [{ filename: 'Slip-gaji.html', content: slip }],
    })
    messageId = info.messageId
  } catch {
    await db.query(
      "UPDATE payslip_emails SET status='FAILED',error_message='Pengiriman gagal' WHERE id=$1",
      [mail.id],
    )
    return true
  }
  await db.query(
    "UPDATE payslip_emails SET status='SENT',sent_at=now(),provider_message_id=$2 WHERE id=$1",
    [mail.id, messageId],
  )
  return true
}
try {
  while (await transaction(dispatch)) {
    /* drain */
  }
} finally {
  await pool.end()
}
