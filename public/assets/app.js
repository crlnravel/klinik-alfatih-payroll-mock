const menu = document.querySelector('.menu-toggle')
const account = document.querySelector('.account')
function toggle(button, open) {
  button.setAttribute('aria-expanded', String(open))
}
menu.onclick = () => {
  toggle(menu, menu.getAttribute('aria-expanded') !== 'true')
  if (account) account.open = false
}
document.addEventListener('click', event => {
  if (account && !account.contains(event.target)) account.open = false
})
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !event.defaultPrevented) {
    if (account) account.open = false
    toggle(menu, false)
    if (document.querySelector('.dialog')) location.href = document.querySelector('.dialog-actions a').href
  }
})

const rows = [...document.querySelectorAll('.record')]
for (const row of rows) {
  row.onclick = event => {
    if (event.target.matches("input")) return
    const detail = row.nextElementSibling
    detail.hidden = !detail.hidden
    toggle(row.querySelector('.reveal'), !detail.hidden)
  }
}
const search = document.querySelector('.search')
if (search) {
  const filters = [...document.querySelectorAll('.toolbar .select')]
  const pager = document.querySelector('.pager span')
  const initial = pager.textContent
  function field(row, filter) {
    return filter.ariaLabel === 'Jabatan' ? row.cells[2].textContent : row.dataset.status
  }
  const tabs = [...document.querySelectorAll('.tabs button')]
  let status = ''
  for (const tab of tabs) {
    tab.onclick = () => {
      for (const item of tabs) item.setAttribute('aria-pressed', item === tab)
      status = tab === tabs[0] ? '' : tab.textContent
      update()
    }
  }
  function update() {
    let count = 0
    const term = search.value.trim().toLowerCase()
    for (const row of rows) {
      row.hidden = (status && status !== row.dataset.status) || !row.textContent.toLowerCase().includes(term) ||
        filters.some(filter => filter.value !== field(row, filter))
      if (row.hidden) {
        const check = row.querySelector("input")
        if (check) check.checked = false
        row.nextElementSibling.hidden = true
        toggle(row.querySelector('.reveal'), false)
      } else if (!row.classList.contains('total')) count++
    }
    document.querySelector('.empty').hidden = count > 0
    refreshSelection()
    pager.textContent = status || term || filters.some(f => f.value) ? count + ' hasil' : initial
  }
  for (const filter of filters) {
    filter.dataset.options = [filter.textContent, ...new Set(rows.map(row => field(row, filter)))].join('|')
    filter.onchange = update
  }
  search.oninput = update
}

const bulk = document.querySelector('.bulk')
const selected = () => rows.filter(row => row.querySelector('input:checked'))
function refreshSelection() {
  if (!bulk) return
  const count = selected().length
  bulk.hidden = count === 0
  bulk.querySelector('span').textContent = count + ' dipilih'
  bulk.querySelector('.copy').textContent = 'Salin email'
}
if (bulk) {
  for (const check of document.querySelectorAll('.code input')) check.onchange = refreshSelection
  bulk.querySelector('.clear').onclick = () => {
    for (const row of selected()) row.querySelector('input').checked = false
    refreshSelection()
  }
  bulk.querySelector('.inspect').onclick = () => {
    const chosen = selected()
    for (const row of chosen) if (row.nextElementSibling.hidden) row.click()
    chosen[0].scrollIntoView({block:'center'})
  }
  bulk.querySelector('.copy').onclick = async event => {
    const button = event.currentTarget
    const emails = selected().map(row => row.nextElementSibling.querySelector('dd:last-child .muted:not(.mono)').textContent)
    try {
      await navigator.clipboard.writeText(emails.join(', '))
      button.textContent = 'Tersalin'
    } catch {
      window.prompt('Salin email', emails.join(', '))
    }
  }
}

// The add and edit views share the same form.
if (document.querySelector('.employee-form')) {
  const params = new URLSearchParams(location.search)
  const adding = params.has('new')
  const person = adding ? null : sampleStaff[params.get('id')] || sampleStaff['KAF-023']
  for (const input of document.querySelectorAll('.field [id]')) {
    const value = person?.[input.id] || ''
    if (input.matches('.select')) input.textContent = value || 'Pilih'
    else input.value = value
  }
  document.querySelector('h1').textContent = person?.nama || 'Tambah karyawan'
  document.querySelector('.head p').textContent = person ? person.kode + ', ' + person.jab : ''
  if (adding) {
    document.title = 'Tambah karyawan'
    document.querySelector('.crumb').lastChild.textContent = ' / Tambah'
  }
  if (person?.kode !== 'KAF-023') document.querySelector('.tablewrap').hidden = true
}

// One floating list, positioned against the active trigger even inside a dialog.
let active
const list = document.createElement('div')
list.className = 'options'
list.id = 'choices'
list.setAttribute('role', 'listbox')
list.hidden = true
document.body.append(list)
function closeOptions(restore = false) {
  if (!active) return
  toggle(active, false)
  if (restore) active.focus({preventScroll:true})
  active = null
  list.hidden = true
}
function placeOptions() {
  if (!active) return
  const box = active.getBoundingClientRect()
  const below = innerHeight - box.bottom - 14
  const above = box.top - 14
  const up = below < 240 && above > below
  list.style.minWidth = Math.min(innerWidth - 24, Math.max(190, box.width)) + 'px'
  list.style.maxHeight = Math.min(284, up ? above : below) + 'px'
  const edge = active.closest(".filter") ? box.right - list.offsetWidth : box.left
  list.style.left = Math.max(12, Math.min(edge, innerWidth - list.offsetWidth - 12)) + 'px'
  list.style.top = (up ? box.top - list.offsetHeight - 6 : box.bottom + 6) + 'px'
}
function openOptions(trigger) {
  closeOptions()
  active = trigger
  toggle(trigger, true)
  list.replaceChildren()
  list.setAttribute('aria-label', trigger.ariaLabel || trigger.labels[0].textContent)
  trigger.dataset.options.split('|').forEach((value, index) => {
    const item = document.createElement('button')
    item.type = 'button'
    item.tabIndex = -1
    item.setAttribute('role', 'option')
    item.setAttribute('aria-selected', value === trigger.textContent)
    item.textContent = value === 'Filter' ? 'Semua jabatan' : value
    item.onclick = () => {
      trigger.value = trigger.closest('.toolbar') && !index ? '' : value
      trigger.textContent = value
      closeOptions(true)
      trigger.dispatchEvent(new Event('change'))
    }
    list.append(item)
  })
  list.hidden = false
  placeOptions()
  const selected = list.querySelector('[aria-selected=true]') || list.firstChild
  selected.focus({preventScroll:true})
  selected.scrollIntoView({block:'nearest'})
}
for (const trigger of document.querySelectorAll('.select')) {
  trigger.setAttribute('aria-controls', list.id)
  trigger.onclick = () => active === trigger ? closeOptions() : openOptions(trigger)
  trigger.onkeydown = event => {
    if (['ArrowUp','ArrowDown'].includes(event.key)) {
      event.preventDefault()
      openOptions(trigger)
    }
  }
}
list.onkeydown = event => {
  const item = event.target
  if (event.key === 'Tab') return closeOptions(true)
  const target = {
    ArrowDown:item.nextElementSibling || list.firstChild,
    ArrowUp:item.previousElementSibling || list.lastChild,
    Home:list.firstChild, End:list.lastChild
  }[event.key]
  if (event.key === 'Escape' || target) {
    event.preventDefault()
    if (target) target.focus()
    else closeOptions(true)
  }
}
document.addEventListener('pointerdown', event => {
  if (!list.contains(event.target) && !active?.contains(event.target)) closeOptions()
})
window.addEventListener('resize', placeOptions)
document.addEventListener('scroll', event => {
  if (event.target !== list) placeOptions()
}, true)

const notice = document.createElement('div')
notice.className = 'notice'
notice.setAttribute('role', 'status')
document.body.append(notice)
let dismissNotice
for (const button of document.querySelectorAll('.copy-number')) {
  const input = button.parentElement.querySelector('#rek')
  if (input) {
    input.oninput = () => { button.disabled = !input.value.trim() }
    input.oninput()
  }
  button.onclick = async () => {
    const digits = input ? input.value.trim() : button.dataset.number
    try {
      await navigator.clipboard.writeText(digits)
      notice.textContent = 'Nomor rekening tersalin'
      clearTimeout(dismissNotice)
      dismissNotice = setTimeout(() => { notice.textContent = '' }, 2000)
    } catch {
      window.prompt('Salin nomor rekening', digits)
    }
  }
}

// Period navigation stays separate from filters on the employee list.
const picker = document.querySelector('.period-picker')
if (picker) {
  const trigger = picker.querySelector('.period-trigger')
  const links = picker.querySelector('#period-links')
  function showPeriods(open) {
    toggle(trigger, open)
    links.hidden = !open
  }
  trigger.onclick = () => showPeriods(links.hidden)
  picker.onkeydown = event => {
    if (event.key === 'Escape') {
      showPeriods(false)
      trigger.focus()
    }
    if (['ArrowDown','ArrowUp'].includes(event.key)) {
      event.preventDefault()
      showPeriods(true)
      const items = [...links.children]
      const current = items.indexOf(document.activeElement)
      const next = event.key === 'ArrowDown' ? current + 1 : current <= 0 ? items.length - 1 : current - 1
      items[next % items.length].focus()
    }
  }
  for (const type of ['click','focusin']) {
    document.addEventListener(type, event => {
      if (!picker.contains(event.target)) showPeriods(false)
    })
  }
}

// Keep the mock period in the URL so Back, reload, and preview agree.
const period = new URLSearchParams(location.search).get('period')
const months = 'Januari Februari Maret April Mei Juni Juli Agustus September Oktober November Desember'.split(' ')
const createDialog = document.querySelector('.dialog-actions')
if (createDialog) {
  const month = document.querySelector('#bln')
  const year = document.querySelector('#thn')
  const updateTarget = () => {
    const number = String(months.indexOf(month.textContent) + 1).padStart(2, '0')
    const key = year.textContent + '-' + number
    createDialog.querySelector('.btn-primary').href = key === '2026-12' ? 'payroll.html' : 'payroll-january.html?period=' + key
  }
  month.onchange = year.onchange = updateTarget
}
if (picker || document.querySelector('.send,.slip-preview')) {
  const key = /^202[67]-(0[1-9]|1[012])$/.test(period) ? period :
    document.querySelector('.payroll-january') ? '2027-01' : '2026-12'
  const [year, number] = key.split('-')
  const month = months[Number(number) - 1]
  const text = month + ' ' + year
  const query = '?period=' + key
  const payroll = key === '2026-12' ? 'payroll.html' : 'payroll-january.html' + query
  document.querySelectorAll('.month').forEach(node => { node.textContent = text })
  document.querySelectorAll('.short-month').forEach(node => { node.textContent = month.slice(0,3) + ' ' + year })
  document.querySelectorAll('.file-month').forEach(node => { node.textContent = month + '-' + year })
  const subject = document.querySelector('#sj')
  if (subject) subject.value = subject.value.replace('Desember 2026', text)
  for (const link of document.querySelectorAll('a[href^="send.html"],a[href^="slip-preview.html"],.new-period')) {
    link.href = link.getAttribute('href').split('?')[0] + query
  }
  document.querySelector('nav a[href="payroll.html"]').href = payroll
  if (createDialog) createDialog.querySelector('a').href = payroll
  if (picker) {
    picker.querySelector('button').ariaLabel = 'Pilih periode, ' + text
    const links = picker.querySelector('#period-links')
    links.querySelector('[aria-current]').removeAttribute('aria-current')
    let current = [...links.children].find(link => link.textContent === text)
    if (!current) {
      current = document.createElement('a')
      current.href = payroll
      current.textContent = text
      links.insertBefore(current, links.lastElementChild)
    }
    current.setAttribute('aria-current', 'page')
  }
}
