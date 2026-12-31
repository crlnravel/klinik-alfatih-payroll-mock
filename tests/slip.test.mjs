import test from 'node:test'
import assert from 'node:assert/strict'
import { slipFile } from '../lib/template.mjs'

test('the attached payslip lists its parts and escapes what people typed', () => {
  const html = slipFile({
    settings: {
      clinic_name: 'Klinik <b>',
      slip_signer_title: 'Bendahara',
      slip_signer_name: '',
    },
    period: { month: 11, year: 2026 },
    name: '<img src=x onerror=alert(1)>',
    job: 'Perawat',
    items: [
      { name: 'Gaji Pokok', type: 'EARNING', amount: 1500000 },
      { name: 'Potongan BPJS', type: 'DEDUCTION', amount: 31000 },
    ],
    gross: 1500000,
    deductions: 31000,
    net: 1469000,
  })
  assert.match(html, /Slip gaji · November 2026/)
  assert.match(html, /Pendapatan[\s\S]*Gaji Pokok[\s\S]*Potongan BPJS/)
  assert.match(html, /Rp 1\.469\.000/)
  assert.doesNotMatch(html, /<img|<b>/)
})
