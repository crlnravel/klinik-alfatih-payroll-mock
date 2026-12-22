import { fill, slipText } from '../lib/template.mjs'

// What the recipient gets, built with the same code as the mail worker.
export default function MailPreview({ settings, components, person, period }) {
  const values = { name: person.name, month: period.month, year: period.year }
  const subject = fill(settings.email_subject, values)
  return (
    <div className="mail-preview">
      <dl>
        <div>
          <dt>Kepada</dt>
          <dd>{person.email || '—'}</dd>
        </div>
        <div>
          <dt>Subjek</dt>
          <dd>{subject}</dd>
        </div>
      </dl>
      <p>{fill(settings.email_body, values)}</p>
      <div className="mail-file">
        <b>Slip-gaji.txt</b>
        <pre>
          {slipText({
            settings,
            subject,
            name: person.name,
            items: components
              .filter((c) => Number(person.amounts?.[c.id]))
              .map((c) => ({ name: c.name, amount: person.amounts[c.id] })),
            gross: person.gross,
            deductions: person.deductions,
            net: person.net,
          })}
        </pre>
      </div>
    </div>
  )
}
