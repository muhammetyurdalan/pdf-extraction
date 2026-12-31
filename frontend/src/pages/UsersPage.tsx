import { useMutation, useQuery } from '@tanstack/react-query'
import { useState } from 'react'
import { useSearchParams } from 'react-router'
import { api, type Role, type User } from '../api'
import { Field, FormDialog } from '../components/Dialog'
import { ChoiceFilter } from '../components/Filters'
import { FilterIcon, PlusIcon } from '../components/icons'
import { fold, getErrorText, ROLES } from '../text'

export function UsersPage({ currentUserId }: { currentUserId: string }) {
  const [params, setParams] = useSearchParams()
  const search = params.get('ara') ?? ''
  const status = params.get('durum') ?? ''
  const [editing, setEditing] = useState<User | 'new' | null>(null)
  const users = useQuery({ queryKey: ['users'], queryFn: api.users })

  function update(key: string, value: string) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (value) next.set(key, value)
        else next.delete(key)
        return next
      },
      { replace: true },
    )
  }

  const rows = (users.data ?? []).filter(
    (user) =>
      (!status || user.isActive === (status === 'aktif')) &&
      [user.name, user.email].some((value) => fold(value).includes(fold(search.trim()))),
  )

  return (
    <>
      <div className="settings-head list">
        <h1>Kullanıcılar</h1>
      </div>
      <div className="commands">
        <button type="button" className="command" onClick={() => setEditing('new')}>
          <PlusIcon /> Kullanıcı ekle
        </button>
      </div>
      <div className="filterbar">
        <label className="search">
          <FilterIcon />
          <input
            type="search"
            aria-label="Kullanıcı ara"
            placeholder="Ad veya e-posta"
            value={search}
            onChange={(event) => update('ara', event.target.value)}
          />
        </label>
        <ChoiceFilter
          label="Durum"
          options={[
            { value: 'aktif', label: 'Aktif' },
            { value: 'pasif', label: 'Pasif' },
          ]}
          value={status}
          onChange={(value) => update('durum', value)}
        />
      </div>
      {users.error && (
        <p className="error" role="alert">
          {getErrorText(users.error)}
        </p>
      )}
      <div className="settings-sheet list">
        <div className="table-wrap">
          <table className="clickable">
            <thead>
              <tr>
                <th>Ad soyad</th>
                <th>E-posta</th>
                <th>Rol</th>
                <th>Durum</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((user) => (
                <tr
                  key={user.id}
                  onClick={() => {
                    if (!getSelection()?.toString()) setEditing(user)
                  }}
                >
                  <td className="strong">
                    {/* The whole row opens the user; this button is for the keyboard */}
                    <button type="button" className="row-open">
                      {user.name.trim() || user.email}
                    </button>
                  </td>
                  <td>{user.email}</td>
                  <td>{ROLES[user.role]}</td>
                  <td>
                    <span className={user.isActive ? 'badge green' : 'badge'}>
                      {user.isActive ? 'Aktif' : 'Pasif'}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {users.isPending && <p className="empty muted">Yükleniyor…</p>}
          {users.isSuccess && rows.length === 0 && (
            <p className="empty muted">Eşleşen kullanıcı yok. Aramayı veya filtreyi değiştirin.</p>
          )}
        </div>
      </div>
      {editing && (
        <UserDialog
          user={editing === 'new' ? undefined : editing}
          isSelf={editing !== 'new' && editing.id === currentUserId}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function UserDialog(props: { user?: User; isSelf: boolean; onClose: () => void }) {
  const { user, isSelf, onClose } = props
  const [form, setForm] = useState({
    firstName: user?.firstName ?? '',
    lastName: user?.lastName ?? '',
    role: user?.role ?? ('ACCOUNTANT' as Role),
    email: '',
    password: '',
    isActive: user?.isActive ?? true,
  })
  const change = (changes: Partial<typeof form>) => setForm({ ...form, ...changes })

  const save = useMutation({
    mutationFn: () => {
      const { email, password, isActive, ...common } = form
      if (!user) return api.createUser({ ...common, email, password })
      return api.updateUser({ ...common, id: user.id, isActive, ...(password && { password }) })
    },
    onSuccess: onClose,
  })

  return (
    <FormDialog
      title={user ? user.email : 'Kullanıcı ekle'}
      submitLabel={user ? 'Değişiklikleri kaydet' : 'Kullanıcıyı ekle'}
      pending={save.isPending}
      error={save.error}
      onSubmit={() => save.mutate()}
      onClose={onClose}
    >
      <Field label="Ad">
        <input
          required
          maxLength={50}
          value={form.firstName}
          onChange={(event) => change({ firstName: event.target.value })}
        />
      </Field>
      <Field label="Soyad">
        <input
          required
          maxLength={50}
          value={form.lastName}
          onChange={(event) => change({ lastName: event.target.value })}
        />
      </Field>
      {!user && (
        <Field label="E-posta" span>
          <input
            type="email"
            required
            maxLength={100}
            autoComplete="off"
            value={form.email}
            onChange={(event) => change({ email: event.target.value })}
          />
        </Field>
      )}
      <Field
        label="Rol"
        hint="Yönetici her şeyi yapar. Müdür kayıt silebilir. Muhasebeci ekler, düzenler ve dışa aktarır."
        span
      >
        <select
          value={form.role}
          disabled={isSelf}
          onChange={(event) => change({ role: event.target.value as Role })}
        >
          {Object.entries(ROLES).map(([role, label]) => (
            <option key={role} value={role}>
              {label}
            </option>
          ))}
        </select>
      </Field>
      <Field
        label={user ? 'Yeni şifre' : 'Şifre'}
        hint={user ? 'Değiştirmeyecekseniz boş bırakın' : 'En az 8 karakter'}
        span
      >
        <input
          type="password"
          autoComplete="new-password"
          required={!user}
          minLength={8}
          value={form.password}
          onChange={(event) => change({ password: event.target.value })}
        />
      </Field>
      {user && !isSelf && (
        <label className="checkbox span">
          <input
            type="checkbox"
            checked={form.isActive}
            onChange={(event) => change({ isActive: event.target.checked })}
          />
          Hesap aktif, giriş yapabilir
        </label>
      )}
    </FormDialog>
  )
}
