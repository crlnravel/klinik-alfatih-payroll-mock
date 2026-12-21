const importDialog = document.querySelector('#import-dialog')
const form = importDialog.querySelector('form')
const fileField = form.querySelector('input')
const confirmImport = form.querySelector('.btn-primary')
const result = form.querySelector('.import-result')
let pending = []

// Quoted delimiters, double quotes, UTF-8 BOM, and spreadsheet line endings.
function parseCSV(source) {
  const text = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n')
  const delimiter = text.split('\n',1)[0].includes(';') ? ';' : ','
  const records = []
  let row = [], field = '', quoted = false, closed = false
  for (let i=0; i<=text.length; i++) {
    const ch = text[i] ?? '\n'
    if (quoted) {
      if (ch !== '"') field += ch
      else if (text[i+1] === '"') { field += '"'; i++ }
      else { quoted = false; closed = true }
    } else if (ch === delimiter || ch === '\n') {
      row.push(field.trim())
      field = ''
      closed = false
      if (ch === '\n') {
        if (row.some(Boolean)) records.push(row)
        row = []
      }
    } else if (ch === '"' && !field && !closed) quoted = true
    else if (closed || ch === '"') throw Error('Periksa tanda kutip pada CSV.')
    else field += ch
  }
  if (quoted) throw Error('Tanda kutip belum ditutup.')
  return records
}

function readStaff(text) {
  const [header,...records] = parseCSV(text)
  const keys = ['kode','nama','jabatan','status','email','bank','rekening','atas_nama']
  const columns = keys.map(key => header?.findIndex(name => name.toLowerCase() === key))
  if (!header || columns.includes(-1) || header.length !== keys.length) throw Error('Kolom tidak sesuai. Gunakan templat CSV.')
  if (!records.length) throw Error('CSV belum berisi data karyawan.')
  const codes = new Set(directory.keys())
  const emails = new Set([...directory.values()].map(person => person.email.toLowerCase()))
  return records.map((row,index) => {
    function fail(message) { throw Error('Baris ' + (index+2) + ' — ' + message) }
    if (row.length !== keys.length || row.some(value => !value)) fail('Lengkapi semua kolom.')
    const [code,nama,jab,type,address,bank,rek,an] = columns.map(i => row[i])
    const kode = code.toUpperCase()
    const email = address.toLowerCase()
    const status = ['Tetap','Trainee','Paruh waktu'].find(item => item.toLowerCase() === type.toLowerCase())
    if (!status) fail('Pilih Tetap, Trainee, atau Paruh waktu.')
    if (!/^\d+$/.test(rek)) fail('Nomor rekening hanya boleh berisi angka.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail('Email tidak valid.')
    if (codes.has(kode)) fail('Kode karyawan sudah digunakan.')
    if (emails.has(email)) fail('Email sudah digunakan.')
    codes.add(kode)
    emails.add(email)
    return {kode,nama,jab,status,email,bank,rek,an}
  })
}

document.querySelector('.import-open').onclick = () => {
  form.reset()
  result.textContent = ''
  confirmImport.disabled = true
  importDialog.showModal()
}
form.querySelector('.cancel').onclick = () => importDialog.close()
fileField.onchange = async () => {
  pending = []
  confirmImport.disabled = true
  result.textContent = ''
  const file = fileField.files[0]
  if (!file) return
  try {
    if (file.size > 1024 * 1024) throw Error('Ukuran maksimum 1 MB.')
    const text = await file.text()
    if (file !== fileField.files[0]) return
    pending = readStaff(text)
    result.textContent = pending.length + ' karyawan siap diimpor — ' +
      pending.slice(0,3).map(person => person.nama).join(', ') + (pending.length > 3 ? '…' : '')
    confirmImport.disabled = false
  } catch (error) { result.textContent = error.message }
}
form.onsubmit = event => {
  event.preventDefault()
  if (!pending.length) return
  try {
    sessionStorage.setItem(importKey,JSON.stringify([...imports,...pending]))
  } catch {
    result.textContent = 'Penyimpanan tab tidak tersedia atau penuh.'
    return
  }
  location.hash = 'imported'
  location.reload()
}
