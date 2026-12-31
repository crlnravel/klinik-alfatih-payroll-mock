// Shared by the on-screen preview and the mail worker, so both show the same text.
export const months =
  'Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split(
    ' ',
  )
export const rupiah = (value) =>
  'Rp ' + Number(value || 0).toLocaleString('id-ID')
export const periodName = (p) => months[p.month - 1] + ' ' + p.year
const escape = (value) =>
  String(value ?? '').replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`)
// The payslip as it is shown on screen and attached to the email. Styles are
// inline so it looks the same in both places.
export function slipMarkup({
  settings,
  period,
  name,
  job,
  items,
  gross,
  deductions,
  net,
}) {
  const line = (label, value, strong) =>
    `<tr style="font-weight:${strong ? 600 : 400}"><td style="padding:3px 0">${escape(label)}</td><td style="padding:3px 0;text-align:right;white-space:nowrap">${rupiah(value)}</td></tr>`
  const part = (title, type, total, totalLabel) => {
    const rows = items.filter((i) => i.type === type)
    if (!rows.length) return ''
    return `<tr><td colspan="2" style="padding:14px 0 4px;font-weight:600;border-top:1px solid #e3e6e8">${title}</td></tr>${rows.map((i) => line(i.name, i.amount)).join('')}${line(totalLabel, total, true)}`
  }
  return `<div style="font:14px/1.5 Outfit,Helvetica,Arial,sans-serif;color:#101112;background:#fff"><div style="display:flex;justify-content:space-between;gap:12px;flex-wrap:wrap"><strong>${escape(settings.clinic_name)}</strong><span>Slip gaji · ${escape(periodName(period))}</span></div><div style="margin:2px 0 12px">${escape([name, job].filter(Boolean).join(' · '))}</div><table style="width:100%;border-collapse:collapse;font:inherit;color:inherit">${part('Pendapatan', 'EARNING', gross, 'Gaji kotor')}${part('Potongan', 'DEDUCTION', deductions, 'Total potongan')}<tr style="font-weight:700;font-size:16px"><td style="padding:12px 0;border-top:2px solid #101112">Gaji bersih</td><td style="padding:12px 0;border-top:2px solid #101112;text-align:right">${rupiah(net)}</td></tr></table><div style="margin-top:28px;text-align:right">${escape(settings.slip_signer_title)}<br><br><br>${escape(settings.slip_signer_name) || '....................'}</div></div>`
}
export const slipFile = (slip) =>
  `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Slip gaji ${escape(periodName(slip.period))}</title><body style="max-width:520px;margin:24px auto;padding:0 16px">${slipMarkup(slip)}</body>`
export function fill(text, { name, month, year }) {
  return String(text || '')
    .replaceAll('{{nama}}', name)
    .replaceAll('{{bulan}}', months[month - 1])
    .replaceAll('{{tahun}}', String(year))
}
