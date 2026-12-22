import { useEffect, useRef } from 'react'
import Link from 'next/link'
import { navigation, groups, home, parentPage } from '../lib/navigation.mjs'
import { post } from './controls'
import Icon from './icons'

function destination(page, [key, label]) {
  // The schema diagram is a plain route handler, not a page of the app.
  const Anchor = key === 'schema' ? 'a' : Link
  return (
    <Anchor
      key={key}
      href={'/' + key}
      aria-current={key === page ? 'page' : undefined}
    >
      {label}
    </Anchor>
  )
}

function Sections({ allowed, page, personal }) {
  return (
    <div className="menu-groups">
      {navigation(allowed)
        .filter((g) => !personal || !g.shortcuts)
        .map(({ title, links, shortcuts }) => (
          <section
            key={title || 'utama'}
            className={shortcuts ? 'operational' : ''}
          >
            {title && <h2>{title}</h2>}
            {links.map((link) => destination(page, link))}
          </section>
        ))}
    </div>
  )
}

export default function Header({ allowed, page, user }) {
  const menu = useRef(null)
  useEffect(() => {
    menu.current.close()
    document.getElementById('account-popover').hidePopover()
  }, [page])
  const words = user.name.trim().split(/\s+/)
  const initials =
    [words[0], words.length > 1 ? words.at(-1) : '']
      .map((word) => Array.from(word)[0])
      .join('')
      .toUpperCase() || '?'
  const content = (personal) => (
    <div className="menu-body">
      <div className="menu-identity">
        <div>
          {user.name}
          <small>{user.role_name}</small>
        </div>
        <button
          className="btn"
          aria-label="Tutup menu"
          onClick={() => menu.current.close()}
        >
          <svg
            aria-hidden="true"
            width="20"
            height="20"
            viewBox="0 0 20 20"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.7"
          >
            <path d="M4 4l12 12M4 16L16 4" />
          </svg>
        </button>
      </div>
      <Sections allowed={allowed} page={page} personal={personal} />
      <button
        type="button"
        className="btn replay-tour"
        onClick={() => {
          menu.current.close()
          document.getElementById('account-popover').hidePopover()
          window.dispatchEvent(new Event('tour:start'))
        }}
      >
        <Icon name="help" />
        <span>Lihat tur</span>
      </button>
      <button
        className="btn signout"
        onClick={async () => {
          await post('logout')
          location.replace('/login')
        }}
      >
        <Icon name="logout" />
        <span>Keluar</span>
      </button>
    </div>
  )
  const shortcuts = navigation(allowed)
    .filter((group) => group.shortcuts)
    .flatMap((group) => group.links)
  return (
    <header>
      <div className="bar">
        <Link className="brand" href={'/' + home(allowed)}>
          <i />
          Klinik Al Fatih
        </Link>
        <nav aria-label="Utama">
          {shortcuts.map((link) => destination(parentPage(page), link))}
        </nav>
        <button
          className="btn menu-trigger avatar"
          popoverTarget="account-popover"
          aria-label={`${initials} · Menu ${user.name}`}
        >
          <span aria-hidden="true">{initials}</span>
        </button>
        <div id="account-popover" popover="auto">
          {content(true)}
        </div>
        <button
          type="button"
          className="btn menu-trigger hamburger"
          aria-label={`Menu · ${user.name}`}
          aria-haspopup="dialog"
          aria-controls="site-menu"
          onClick={() => menu.current.showModal()}
        >
          <svg
            aria-hidden="true"
            width="21"
            height="21"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
          >
            <path d="M3 5h18M3 12h18M3 19h18" />
          </svg>
        </button>
      </div>
      <dialog
        id="site-menu"
        ref={menu}
        aria-label="Menu"
        onClick={(e) => {
          if (e.target === menu.current) menu.current.close()
        }}
      >
        {content(false)}
      </dialog>
    </header>
  )
}

export function Subnav({ page, allowed }) {
  const links = Object.entries(groups[parentPage(page)] || {}).filter(
    ([path]) => allowed.includes(path),
  )
  if (links.length < 2) return null
  return (
    <nav className="subnav" aria-label="Bagian">
      {links.map(([path, label]) => (
        <Link
          key={path}
          aria-current={path === page ? 'page' : undefined}
          href={'/' + path}
        >
          {label}
        </Link>
      ))}
    </nav>
  )
}
