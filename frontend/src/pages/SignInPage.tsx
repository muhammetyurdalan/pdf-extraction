import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { api } from '../api'
import { Field } from '../components/Dialog'
import { SplitLayout } from '../components/SplitLayout'
import { getErrorText } from '../text'

export function SignInPage({ onSignIn }: { onSignIn: (token: string) => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const signIn = useMutation({ mutationFn: api.signIn, onSuccess: onSignIn })

  function submit(event: FormEvent) {
    event.preventDefault()
    signIn.mutate({ email, password })
  }

  return (
    <SplitLayout>
      <form onSubmit={submit}>
        <h1>Giriş yap</h1>
        <p>Devam etmek için hesabınıza girin.</p>
        <Field label="E-posta">
          <input
            type="email"
            autoComplete="username"
            autoFocus
            required
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field label="Şifre">
          <input
            type="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        {signIn.error && (
          <p className="error" role="alert">
            {getErrorText(signIn.error)}
          </p>
        )}
        <button className="button primary" disabled={signIn.isPending}>
          {signIn.isPending ? 'Giriş yapılıyor…' : 'Giriş yap'}
        </button>
      </form>
      <p className="sign-in-switch">
        Kurumunuzun hesabı yok mu? <Link to="/kurum-kaydi">Kurum olarak kaydol</Link>
      </p>
    </SplitLayout>
  )
}
