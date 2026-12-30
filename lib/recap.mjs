import { months } from './template.mjs'

// One row per person for a year of finalized slips, given oldest month first.
// Someone since deleted is matched by the name printed on their slips.
export function recap(slips) {
  const people = new Map()
  for (const slip of slips) {
    const key = String(slip.employee ?? 'n:' + slip.name.toLowerCase())
    if (!people.has(key))
      people.set(key, {
        key,
        months: {},
        amounts: {},
        gross: 0,
        deductions: 0,
        net: 0,
      })
    const person = people.get(key)
    // The latest slip decides how a person is shown.
    Object.assign(person, { code: slip.code, name: slip.name, job: slip.job })
    const month = (person.months[slip.month] ??= {
      gross: 0,
      deductions: 0,
      net: 0,
    })
    for (const total of ['gross', 'deductions', 'net']) {
      month[total] += Number(slip[total])
      person[total] += Number(slip[total])
    }
    for (const [id, amount] of Object.entries(slip.amounts || {}))
      person.amounts[id] = (person.amounts[id] || 0) + Number(amount)
  }
  // Employee code order, then anyone since deleted.
  return [...people.values()].sort(
    (a, b) =>
      !a.code - !b.code || (a.code || a.name).localeCompare(b.code || b.name),
  )
}

// Text that a spreadsheet would run as a formula is kept as text.
function cell(value) {
  let text = String(value ?? '')
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = "'" + text
  return /[;"\r\n]/.test(text) ? '"' + text.replaceAll('"', '""') + '"' : text
}

// The columns of the clinic's salary sheet, then take-home pay month by month.
export function recapCsv(people, components) {
  const earnings = components.filter((c) => c.type === 'EARNING')
  const deductions = components.filter((c) => c.type === 'DEDUCTION')
  const numbers = (person) => [
    ...earnings.map((c) => person.amounts[c.id] || 0),
    person.gross,
    ...deductions.map((c) => person.amounts[c.id] || 0),
    person.deductions,
    person.net,
    // Left empty when nothing was paid that month.
    ...months.map((_, i) => person.months[i + 1]?.net ?? ''),
  ]
  const rows = people.map(numbers)
  // A month nobody was paid stays empty here too.
  const total = rows[0]?.map((_, column) =>
    rows.every((row) => row[column] === '')
      ? ''
      : rows.reduce((sum, row) => sum + Number(row[column]), 0),
  )
  return [
    [
      'No',
      'Nama',
      'Jabatan',
      ...earnings.map((c) => c.name),
      'Total gaji kotor',
      ...deductions.map((c) => c.name),
      'Total potongan',
      'Gaji bersih',
      ...months.map((name) => 'Bersih ' + name),
    ],
    ...people.map((person, i) => [i + 1, person.name, person.job, ...rows[i]]),
    ...(total ? [['', 'Total', '', ...total]] : []),
  ]
    .map((line) => line.map(cell).join(';'))
    .join('\r\n')
}
