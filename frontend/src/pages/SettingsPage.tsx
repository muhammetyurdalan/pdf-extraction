import '@fontsource-variable/google-sans'
import { Navigate, NavLink, Route, Routes } from 'react-router'
import type { User } from '../api'
import { getSettingsPages } from '../components/Layout'
import { AccountPage } from './AccountPage'
import { CompanyPage } from './CompanyPage'
import { UsersPage } from './UsersPage'

/** A frameless menu on the soft fill and the open page beside it. */
export function SettingsPage({ user }: { user: User }) {
  const pages = getSettingsPages(user)
  return (
    <div className="settings">
      <nav className="settings-menu" aria-label="Ayarlar">
        {pages.map(({ to, label, icon: Icon }) => (
          <NavLink key={to} to={to}>
            <Icon size={20} />
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="settings-content">
        <Routes>
          <Route
            path="kurum"
            element={<CompanyPage company={user.company} canEdit={user.role === 'ADMIN'} />}
          />
          {user.role === 'ADMIN' && (
            <Route path="kullanicilar" element={<UsersPage currentUserId={user.id} />} />
          )}
          <Route path="hesap" element={<AccountPage user={user} />} />
          <Route path="*" element={<Navigate to={pages[0]!.to} replace />} />
        </Routes>
      </div>
    </div>
  )
}
