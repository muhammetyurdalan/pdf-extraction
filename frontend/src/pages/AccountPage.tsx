import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { api, type User } from '../api'
import { Field } from '../components/Dialog'
import { getErrorText, ROLES } from '../text'

/** Own name and password. */
export function AccountPage({ user }: { user: User }) {
  return (
    <>
      <div className="settings-head">
        <h1>Hesabım</h1>
      </div>
      <div className="settings-sheet">
        <ProfileForm user={user} />
        <PasswordForm email={user.email} />
      </div>
    </>
  )
}

function Result({ error, success }: { error: unknown; success?: string | false }) {
  if (error) {
    return (
      <p className="error" role="alert">
        {getErrorText(error)}
      </p>
    )
  }
  return (
    <p className="success" role="status">
      {success}
    </p>
  )
}

function ProfileForm({ user }: { user: User }) {
  const [firstName, setFirstName] = useState(user.firstName)
  const [lastName, setLastName] = useState(user.lastName)
  const save = useMutation({ mutationFn: api.updateProfile })
  const dirty = firstName.trim() !== user.firstName || lastName.trim() !== user.lastName

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate({ firstName: firstName.trim(), lastName: lastName.trim() })
  }

  return (
    <form onSubmit={submit}>
      <h2>Profil</h2>
      <div className="settings-fields">
        <Field label="Ad">
          <input
            required
            maxLength={50}
            autoComplete="given-name"
            value={firstName}
            onChange={(event) => setFirstName(event.target.value)}
          />
        </Field>
        <Field label="Soyad">
          <input
            required
            maxLength={50}
            autoComplete="family-name"
            value={lastName}
            onChange={(event) => setLastName(event.target.value)}
          />
        </Field>
        <Field label="E-posta">
          <input value={user.email} readOnly />
        </Field>
        <Field label="Rol">
          <input value={ROLES[user.role]} readOnly />
        </Field>
      </div>
      <Result error={save.error} success={save.isSuccess && !dirty && 'Profiliniz kaydedildi.'} />
      <button className="button primary" disabled={!dirty || save.isPending}>
        Kaydet
      </button>
    </form>
  )
}

const EMPTY = { current: '', next: '', repeat: '' }

function PasswordForm({ email }: { email: string }) {
  const [form, setForm] = useState(EMPTY)
  const save = useMutation({
    mutationFn: api.changePassword,
    onSuccess: () => setForm(EMPTY),
  })
  const mismatch = form.repeat !== '' && form.repeat !== form.next

  function submit(event: FormEvent) {
    event.preventDefault()
    if (form.repeat !== form.next) return
    save.mutate({ currentPassword: form.current, newPassword: form.next })
  }

  const input = (key: keyof typeof EMPTY, autoComplete: string) => (
    <input
      type="password"
      required
      autoComplete={autoComplete}
      minLength={key === 'current' ? undefined : 8}
      aria-invalid={(key === 'repeat' && mismatch) || undefined}
      value={form[key]}
      onChange={(event) => {
        save.reset()
        setForm({ ...form, [key]: event.target.value })
      }}
    />
  )

  return (
    <form onSubmit={submit}>
      <h2>Şifre değiştir</h2>
      {/* Tells password managers which account this is */}
      <input type="email" autoComplete="username" value={email} readOnly hidden />
      <div className="settings-fields">
        <Field label="Mevcut şifre">{input('current', 'current-password')}</Field>
        <span className="field-gap" />
        <Field label="Yeni şifre" hint="En az 8 karakter">
          {input('next', 'new-password')}
        </Field>
        <Field label="Yeni şifre (tekrar)" hint={mismatch ? 'Şifreler aynı değil' : undefined}>
          {input('repeat', 'new-password')}
        </Field>
      </div>
      <Result error={save.error} success={save.isSuccess && 'Şifreniz değiştirildi.'} />
      <button className="button" disabled={save.isPending || mismatch}>
        Şifreyi değiştir
      </button>
    </form>
  )
}
