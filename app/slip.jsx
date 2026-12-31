'use client'
import { useState } from 'react'
import { fill, slipMarkup } from '../lib/template.mjs'

// What the recipient gets, built with the same code as the mail worker.
export default function SlipPreview({ settings, components, person, period }) {
  const [tab, setTab] = useState('slip')
  const values = { name: person.name, month: period.month, year: period.year }
  return (
    <div className="mail-preview">
      <div className="segments" role="group" aria-label="Pratinjau">
        {[
          ['slip', 'Slip'],
          ['email', 'Email'],
        ].map(([key, label]) => (
          <button
            key={key}
            type="button"
            aria-pressed={tab === key}
            onClick={() => setTab(key)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'slip' ? (
        <div
          className="slip-paper"
          // slipMarkup escapes every value it is given.
          dangerouslySetInnerHTML={{
            __html: slipMarkup({
              settings,
              period,
              name: person.name,
              job: person.job,
              items: components
                .filter((c) => Number(person.amounts?.[c.id]))
                .map((c) => ({
                  name: c.name,
                  type: c.type,
                  amount: person.amounts[c.id],
                })),
              gross: person.gross,
              deductions: person.deductions,
              net: person.net,
            }),
          }}
        />
      ) : (
        <div className="mail-text">
          <dl>
            <div>
              <dt>Kepada</dt>
              <dd>{person.email || '—'}</dd>
            </div>
            <div>
              <dt>Subjek</dt>
              <dd>{fill(settings.email_subject, values)}</dd>
            </div>
            <div>
              <dt>Lampiran</dt>
              <dd>Slip-gaji.html</dd>
            </div>
          </dl>
          <p>{fill(settings.email_body, values)}</p>
        </div>
      )}
    </div>
  )
}
