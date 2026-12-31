import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { Link } from 'react-router'
import { api, type Registration } from '../api'
import { Field } from '../components/Dialog'
import { SplitLayout } from '../components/SplitLayout'
import { TaxNumberInput } from '../components/TaxNumberInput'
import { getErrorText } from '../text'

const EMPTY: Registration = {
  companyName: '',
  taxNumber: '',
  firstName: '',
  lastName: '',
  email: '',
  password: '',
}

/** A new company and its first admin. Everyone else is added by that admin. */
export function RegisterPage({ onSignIn }: { onSignIn: (token: string) => void }) {
  const [form, setForm] = useState(EMPTY)
  const register = useMutation({ mutationFn: api.registerCompany, onSuccess: onSignIn })
  const change = (changes: Partial<Registration>) => setForm({ ...form, ...changes })

  function submit(event: FormEvent) {
    event.preventDefault()
    if (!register.isPending) register.mutate(form)
  }

  return (
    <SplitLayout>
      <form onSubmit={submit}>
        <h1>Kurum olarak kaydol</h1>
        <p>Kurumunuzun hesabını açın, ilk yöneticisi siz olun.</p>
        <p className="notice">
          Eğer bir şirkete bağlıysanız ve o şirketin hesabı mevcutsa, şirket admini sizi
          eklemelidir. Aksi takdirde yeni bir şirket için kaydolunuz.
        </p>
        <Field label="Kurum unvanı">
          <input
            autoComplete="organization"
            autoFocus
            required
            maxLength={255}
            value={form.companyName}
            onChange={(event) => change({ companyName: event.target.value })}
          />
        </Field>
        <Field label="VKN / TCKN" hint="VKN 10, şahıs şirketleri için TCKN 11 haneli">
          <TaxNumberInput
            value={form.taxNumber}
            onChange={(taxNumber) => change({ taxNumber })}
          />
        </Field>
        <div className="form-pair">
          <Field label="Adınız">
            <input
              autoComplete="given-name"
              required
              maxLength={50}
              value={form.firstName}
              onChange={(event) => change({ firstName: event.target.value })}
            />
          </Field>
          <Field label="Soyadınız">
            <input
              autoComplete="family-name"
              required
              maxLength={50}
              value={form.lastName}
              onChange={(event) => change({ lastName: event.target.value })}
            />
          </Field>
        </div>
        <Field label="E-posta">
          <input
            type="email"
            autoComplete="username"
            required
            maxLength={100}
            value={form.email}
            onChange={(event) => change({ email: event.target.value })}
          />
        </Field>
        <Field label="Şifre" hint="En az 8 karakter">
          <input
            type="password"
            autoComplete="new-password"
            required
            minLength={8}
            value={form.password}
            onChange={(event) => change({ password: event.target.value })}
          />
        </Field>
        {register.error && (
          <p className="error" role="alert">
            {getErrorText(register.error)}
          </p>
        )}
        <button className="button primary" disabled={register.isPending}>
          {register.isPending ? 'Kaydediliyor…' : 'Kurumu kaydet'}
        </button>
      </form>
      <p className="sign-in-switch">
        Hesabınız var mı? <Link to="/">Giriş yap</Link>
      </p>
    </SplitLayout>
  )
}
