import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { api } from '../api'
import { Field } from '../components/Dialog'
import { HowItWorks } from '../components/HowItWorks'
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
    <main className="sign-in">
      <section className="sign-in-intro">
        <Brand />
        <h2>Faturayı yükleyin, KDV listeniz hazır olsun.</h2>
        <HowItWorks />
      </section>
      <form onSubmit={submit}>
        <Brand />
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
    </main>
  )
}

function Brand() {
  return (
    <div className="sign-in-brand">
      <img src="/favicon.svg" alt="" width="44" height="44" />
      KDV Hesapla
    </div>
  )
}
