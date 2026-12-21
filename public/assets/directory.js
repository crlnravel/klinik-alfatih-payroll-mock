// Directory imports never change an already issued payroll.
const directory = new Map(Object.entries(sampleStaff))
const importKey = 'clinic-demo-imports'
let imports = []
try {
  imports = JSON.parse(sessionStorage.getItem(importKey) || '[]')
  for (const employee of imports) directory.set(employee.kode, employee)
} catch { /* Sandboxed previews can disable session storage. */ }

const money = value => value ? value.toLocaleString('id-ID') : '-'
function salary(person) {
  const p = person.pay
  const income = [p.GAJI_POKOK, p.TUNJ_JABATAN, p.JASA_LAIN, p.LEMBUR, p.JASA_LAYANAN]
  const gross = income.reduce((sum, value) => sum + (value || 0), 0)
  const deductions = (p.POT_BPJS || 0) + (p.POT_LAIN || 0)
  return {income, gross, deductions, net:gross - deductions}
}
function employeeCells(row, detail, person) {
  const {kode, nama, jab, status, bank, rek, email} = person
  row.dataset.status = status
  row.querySelector('input').ariaLabel = 'Pilih ' + nama
  row.querySelector('.code span').textContent = kode
  row.querySelector('b').textContent = nama
  row.cells[2].textContent = jab
  const badge = row.querySelector('.badge')
  badge.textContent = status
  badge.classList.toggle('b-info', status === 'Trainee')
  detail.querySelector('dd').textContent = kode
  detail.querySelector('.mono').previousSibling.textContent = bank + ' '
  detail.querySelector('.mono').textContent = '••••' + rek.slice(-4)
  detail.querySelector('.copy-number').dataset.number = rek
  detail.querySelector('.muted:not(.mono)').textContent = email
  detail.querySelector('a').href = 'employee-form.html?id=' + encodeURIComponent(kode)
}
function payrollCells(row, detail, person) {
  const {income, gross, deductions, net} = salary(person)
  row.querySelector('b').textContent = person.nama
  row.querySelector('small').textContent = person.jab
  if (!document.querySelector('.send')) {
    row.cells[1].textContent = money(gross)
    row.cells[2].textContent = money(deductions)
    row.cells[3].textContent = money(net)
    const amounts = [gross,deductions,...income]
    detail.querySelectorAll('dd').forEach((dd,i) => { dd.textContent = money(amounts[i]) })
    return
  }
  const sent = ['KAF-004','KAF-014'].includes(person.kode)
  const failed = person.kode === 'KAF-005'
  row.cells[1].textContent = money(net)
  const badge = row.querySelector('.badge')
  badge.className = 'badge ' + (failed ? 'b-danger' : sent ? 'b-success' : 'b-info')
  badge.textContent = row.dataset.status = failed ? 'Gagal' : sent ? 'Terkirim' : 'Siap dikirim'
  detail.querySelector('dd').textContent = person.email
  if (sent || failed) {
    detail.querySelector('dl').insertAdjacentHTML('beforeend',
      '<div><dt>Keterangan</dt><dd>' + (failed ? 'Alamat ditolak server email' :
        '5 <span class="short-month">Des 2026</span>, 09:12') + '</dd></div>')
  }
  const link = detail.querySelector('a')
  link.dataset.employee = person.kode
  if (sent || failed) link.textContent = sent ? 'Kirim ulang' : 'Coba lagi'
}

const template = document.querySelector('#row-template')
if (template) {
  const employees = document.querySelector('.employees')
  const people = employees ? [...directory.values()] : Object.values(sampleStaff)
  const body = document.querySelector('.tablewrap tbody')
  people.forEach((person,i) => {
    const pair = template.content.cloneNode(true)
    const [row, detail] = pair.querySelectorAll('tr')
    detail.id = 'detail' + (i+1)
    row.querySelector('.reveal').setAttribute('aria-controls',detail.id)
    row.querySelector('.reveal').ariaLabel = 'Rincian ' + person.nama
    if (employees) employeeCells(row, detail, person)
    else payrollCells(row, detail, person)
    body.append(pair)
  })
}

function previewSlip(person) {
  const {income, gross, deductions, net} = salary(person)
  const amount = [...income, gross, person.pay.POT_BPJS, person.pay.POT_LAIN, deductions]
  document.querySelectorAll('.card tbody .num').forEach((cell,i) => {
    const target = cell.querySelector('b') || cell
    target.textContent = money(amount[i])
  })
  document.querySelector('.net-pay').textContent = 'Rp ' + money(net)
  const [name, job, bank] = document.querySelectorAll('.slip-identity b')
  name.textContent = person.nama
  job.textContent = person.jab
  bank.firstChild.textContent = person.rek + ' / ' + person.bank
  bank.querySelector('button').dataset.number = person.rek
  document.querySelector('h1').textContent = 'Slip ' + person.nama
  document.querySelector('.recipient').textContent = person.nama
  document.querySelector('#to').value = person.email
  document.querySelector('#sj').value = 'Slip Gaji Desember 2026 - ' + person.nama
  document.querySelector('#isi').firstChild.textContent = 'Yth. ' + person.nama + ','
  document.querySelector('.file-month').nextSibling.textContent = '-' + person.nama.replaceAll(' ','-') + '.pdf'
}
if (document.querySelector('.slip-preview')) {
  const id = new URLSearchParams(location.search).get('id')
  previewSlip(Object.hasOwn(sampleStaff,id) ? sampleStaff[id] : sampleStaff['KAF-006'])
}
