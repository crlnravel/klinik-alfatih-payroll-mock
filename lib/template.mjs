// Shared by the on-screen preview and the mail worker, so both show the same text.
export const months =
  'Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split(
    ' ',
  )
export const rupiah = (value) =>
  'Rp ' + Number(value || 0).toLocaleString('id-ID')
export const periodName = (p) => months[p.month - 1] + ' ' + p.year
// The attached slip, line by line.
export function slipText({
  settings,
  subject,
  name,
  items,
  gross,
  deductions,
  net,
}) {
  return [
    settings.clinic_name,
    subject,
    name,
    ...items.map((i) => i.name + ' ' + rupiah(i.amount)),
    'Gaji kotor ' + rupiah(gross),
    'Potongan ' + rupiah(deductions),
    'Gaji bersih ' + rupiah(net),
    settings.slip_signer_name,
    settings.slip_signer_title,
  ].join('\n')
}
export function fill(text, { name, month, year }) {
  return String(text || '')
    .replaceAll('{{nama}}', name)
    .replaceAll('{{bulan}}', months[month - 1])
    .replaceAll('{{tahun}}', String(year))
}
