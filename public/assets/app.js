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
  if (event.key === 'Escape') {
    if (account) account.open = false
    toggle(menu, false)
    if (document.querySelector('.dialog')) location.href = 'payroll.html'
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
  const filters = [...document.querySelectorAll('.toolbar select')]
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
        filters.some(filter => filter.selectedIndex && filter.value !== field(row, filter))
      if (row.hidden) {
        const check = row.querySelector("input")
        if (check) check.checked = false
        row.nextElementSibling.hidden = true
        toggle(row.querySelector('.reveal'), false)
      } else if (!row.classList.contains('total')) count++
    }
    document.querySelector('.empty').hidden = count > 0
    refreshSelection()
    pager.textContent = status || term || filters.some(f => f.selectedIndex) ? count + ' hasil' : initial
  }
  for (const filter of filters) {
    for (const value of new Set(rows.map(row => field(row, filter)))) filter.add(new Option(value))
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
