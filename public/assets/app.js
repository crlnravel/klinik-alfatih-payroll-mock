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
  row.onclick = () => {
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
    return filter.ariaLabel === 'Jabatan' ? row.cells[1].textContent : row.dataset.status
  }
  function update() {
    let count = 0
    const term = search.value.trim().toLowerCase()
    for (const row of rows) {
      row.hidden = !row.textContent.toLowerCase().includes(term) ||
        filters.some(filter => filter.selectedIndex && filter.value !== field(row, filter))
      if (row.hidden) {
        row.nextElementSibling.hidden = true
        toggle(row.querySelector('.reveal'), false)
      } else if (!row.classList.contains('total')) count++
    }
    document.querySelector('.empty').hidden = count > 0
    pager.textContent = term || filters.some(f => f.selectedIndex) ? count + ' hasil' : initial
  }
  for (const filter of filters) {
    for (const value of new Set(rows.map(row => field(row, filter)))) filter.add(new Option(value))
    filter.onchange = update
  }
  search.oninput = update
}
