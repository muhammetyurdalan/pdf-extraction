import { type ReactNode, useState } from 'react'
import { Link, NavLink, useLocation } from 'react-router'
import type { User } from '../api'
import { ROLES } from '../text'
import { GlobalSearch } from './GlobalSearch'
import {
  AccountIcon,
  BackIcon,
  CompanyIcon,
  FileIcon,
  LogoutIcon,
  PaletteIcon,
  SettingsIcon,
  UserIcon,
} from './icons'
import { Popover } from './Popover'
import { ThemeDrawer, useLook } from './ThemeDrawer'

export const SETTINGS_PATH = '/ayarlar'

export const getSettingsPages = (user: User) => [
  { to: `${SETTINGS_PATH}/kurum`, label: 'Kurum', icon: CompanyIcon },
  ...(user.role === 'ADMIN'
    ? [{ to: `${SETTINGS_PATH}/kullanicilar`, label: 'Kullanıcılar', icon: UserIcon }]
    : []),
  { to: `${SETTINGS_PATH}/hesap`, label: 'Hesabım', icon: AccountIcon },
]

interface Props {
  user: User
  onSignOut: () => void
  children: ReactNode
}

/** Top bar on the user's surface colour; phones also get a tab bar at the bottom. */
export function Layout({ user, onSignOut, children }: Props) {
  const theme = useLook(user)
  const [choosingTheme, setChoosingTheme] = useState(false)
  const inSettings = useLocation().pathname.startsWith(SETTINGS_PATH)
  const tabs = inSettings
    ? getSettingsPages(user)
    : [
        { to: '/', label: 'KDV listesi', icon: FileIcon },
        { to: SETTINGS_PATH, label: 'Ayarlar', icon: SettingsIcon },
      ]

  return (
    <>
      <header className="bar">
        <div className="bar-start">
          {inSettings && (
            <Link to="/" className="bar-button bar-back" aria-label="KDV listesine dön">
              <BackIcon size={20} />
            </Link>
          )}
          <Link to="/" className="bar-home">
            <img src="/favicon.svg" alt="" width="24" height="24" />
            <span>KDV Hesapla</span>
          </Link>
          <nav aria-label="Ana menü">
            <NavLink to="/" end className="bar-link">
              KDV listesi
            </NavLink>
          </nav>
        </div>
        <GlobalSearch isAdmin={user.role === 'ADMIN'} />
        <div className="bar-end">
          <button
            type="button"
            className="bar-button"
            aria-label="Görünüm"
            title="Görünüm"
            onClick={() => setChoosingTheme(true)}
          >
            <PaletteIcon size={19} />
          </button>
          <ProfileMenu user={user} onSignOut={onSignOut} />
        </div>
      </header>
      <main className="app-main">{children}</main>
      {tabs.length > 1 && (
        <nav className="tab-bar" aria-label={inSettings ? 'Ayarlar' : 'Alt menü'}>
          {tabs.map(({ to, label, icon: Icon }) => (
            <NavLink key={to} to={to} end={to === '/'}>
              <span>
                <Icon size={22} />
              </span>
              {label}
            </NavLink>
          ))}
        </nav>
      )}
      {choosingTheme && <ThemeDrawer {...theme} onClose={() => setChoosingTheme(false)} />}
    </>
  )
}

function ProfileMenu({ user, onSignOut }: { user: User; onSignOut: () => void }) {
  const name = user.name.trim() || user.email
  const initials =
    [user.firstName, user.lastName].map((part) => part.trim().charAt(0)).join('') ||
    user.email.charAt(0)
  return (
    <Popover
      className="bar-button profile"
      ariaLabel={`Hesap menüsü: ${name}`}
      panelClassName="profile-menu"
      label={
        <>
          <span className="avatar">{initials.toLocaleUpperCase('tr')}</span>
          <span className="profile-name">{name}</span>
        </>
      }
    >
      {(close) => (
        <>
          <div className="profile-head">
            <strong>{name}</strong>
            <small>{user.company.name}</small>
            <small>{ROLES[user.role]}</small>
          </div>
          <hr />
          <Link to={`${SETTINGS_PATH}/hesap`} className="option menu" onClick={close}>
            <AccountIcon /> Hesabım
          </Link>
          <Link to={SETTINGS_PATH} className="option menu" onClick={close}>
            <SettingsIcon /> Ayarlar
          </Link>
          <hr />
          <button type="button" className="option menu danger" onClick={onSignOut}>
            <LogoutIcon /> Çıkış yap
          </button>
        </>
      )}
    </Popover>
  )
}
