import test from 'node:test'
import assert from 'node:assert/strict'
import { recap, recapCsv } from '../lib/recap.mjs'

test('a year of slips adds up per person and exports safely', () => {
  const slip = (employee, month, name, gross, deductions) => ({
    employee,
    code: employee && 'KAF-00' + employee,
    name,
    job: 'Perawat',
    month,
    gross,
    deductions,
    net: gross - deductions,
    amounts: { 1: gross, 6: deductions },
  })
  const people = recap([
    slip('2', 1, 'Bima', 1000, 100),
    slip(null, 1, '=HYPERLINK("x")', 500, 0),
    slip('2', 3, 'dr. Bima', 2000, 100),
  ])
  assert.equal(people.length, 2)
  assert.deepEqual(
    [people[0].name, people[0].gross, people[0].deductions, people[0].net],
    ['dr. Bima', 3000, 200, 2800],
  )
  const lines = recapCsv(people, [
    { id: '1', name: 'Gaji Pokok', type: 'EARNING' },
    { id: '6', name: 'Potongan BPJS', type: 'DEDUCTION' },
  ]).split('\r\n')
  assert.match(lines[0], /^No;Nama;Jabatan;Gaji Pokok;Total gaji kotor;/)
  // February was not paid, so it stays empty.
  assert.match(
    lines[1],
    /^1;dr\. Bima;Perawat;3000;3000;200;200;2800;900;;1900;/,
  )
  assert(lines[2].includes(`"'=HYPERLINK(""x"")"`))
  assert.match(lines[3], /^;Total;;3500;3500;200;200;3300;1400;;1900;/)
})
