import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { Navigate, Route, Routes } from 'react-router'
import { api, getToken, setSignedOutHandler, setToken } from './api'
import { Layout, SETTINGS_PATH } from './components/Layout'
import { SettingsPage } from './pages/SettingsPage'
import { SignInPage } from './pages/SignInPage'
import { VatsPage } from './pages/VatsPage'
import { getErrorText } from './text'

export function App() {
  const queryClient = useQueryClient()
  const [signedIn, setSignedIn] = useState(Boolean(getToken()))

  function signOut() {
    setToken(null)
    queryClient.clear()
    setSignedIn(false)
  }

  useEffect(() => setSignedOutHandler(signOut))

  const user = useQuery({ queryKey: ['user'], queryFn: api.user, enabled: signedIn })

  if (!signedIn) {
    return (
      <SignInPage
        onSignIn={(token) => {
          setToken(token)
          setSignedIn(true)
        }}
      />
    )
  }
  if (user.error) {
    return (
      <div className="full-message">
        <p>{getErrorText(user.error)}</p>
        <button className="button" onClick={() => user.refetch()}>
          Tekrar dene
        </button>
      </div>
    )
  }
  if (!user.data) return <div className="full-message">Yükleniyor…</div>
  return (
    <Layout user={user.data} onSignOut={signOut}>
      <Routes>
        <Route path="/" element={<VatsPage canDelete={user.data.role !== 'ACCOUNTANT'} />} />
        <Route path={`${SETTINGS_PATH}/*`} element={<SettingsPage user={user.data} />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}
