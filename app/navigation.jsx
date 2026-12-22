import { useRef } from 'react'
import { navigation } from '../lib/navigation.mjs'
import { post, roleNames } from './controls'

function destination(page, [key, label]) {
  return (
    <a
      key={key}
      href={'/' + key}
      aria-current={key === page ? 'page' : undefined}
    >
      {label}
    </a>
  )
}

export function Sections({ allowed, page, drawer = false }) {
  return (
    <div className={drawer ? 'menu-groups' : 'menu-map'}>
      {navigation(allowed).map(({ title, links, shortcuts }) => (
        <section key={title} className={shortcuts ? 'operational' : ''}>
          <h2>{title}</h2>
          {links.map((link) => destination(page, link))}
        </section>
      ))}
    </div>
  )
}

export default function Header({ allowed, page, user }) {
  const menu = useRef(null)
  const shortcuts = navigation(allowed)
    .filter((group) => group.shortcuts)
    .flatMap((group) => group.links)
  return (
    <header>
      <div className="bar">
        <a className="brand" href="/menu">
          <i />
          Klinik Al Fatih
        </a>
        <nav aria-label="Utama">
          {shortcuts.map((link) => destination(page, link))}
        </nav>
        <button
          type="button"
          className="btn menu-trigger"
          aria-label="Menu"
          aria-haspopup="dialog"
          aria-controls="site-menu"
          onClick={() => menu.current.showModal()}
        >
          <span>Menu</span>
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
        <div className="menu-body">
          <div className="menu-identity">
            <div>
              {user.name}
              <small>{roleNames[user.role]}</small>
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
          <Sections allowed={allowed} page={page} drawer />
          <button
            className="btn signout"
            onClick={async () => {
              await post('logout')
              location.replace('/login')
            }}
          >
            Keluar
          </button>
        </div>
      </dialog>
    </header>
  )
}
