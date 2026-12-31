import { useMutation } from '@tanstack/react-query'
import { type FormEvent, useState } from 'react'
import { api, type Company } from '../api'
import { Field } from '../components/Dialog'
import { Result } from '../components/Result'
import { TaxNumberInput } from '../components/TaxNumberInput'

/** Name and tax number of the own company. Only its admin may change them. */
export function CompanyPage({ company, canEdit }: { company: Company; canEdit: boolean }) {
  return (
    <>
      <div className="settings-head">
        <h1>Kurum</h1>
      </div>
      <div className="settings-sheet">
        {canEdit ? <CompanyForm company={company} /> : <CompanyDetails company={company} />}
      </div>
    </>
  )
}

function CompanyDetails({ company }: { company: Company }) {
  return (
    <form>
      <h2>Kurum bilgileri</h2>
      <div className="settings-fields">
        <Field label="Kurum unvanı">
          <input value={company.name} readOnly />
        </Field>
        <Field label="VKN / TCKN">
          <input value={company.taxNumber ?? 'Girilmemiş'} readOnly />
        </Field>
      </div>
      <p className="muted">Bu bilgileri yalnızca kurum yöneticisi değiştirebilir.</p>
    </form>
  )
}

function CompanyForm({ company }: { company: Company }) {
  const [name, setName] = useState(company.name)
  const [taxNumber, setTaxNumber] = useState(company.taxNumber ?? '')
  const save = useMutation({ mutationFn: api.updateCompany })
  const dirty = name.trim() !== company.name || taxNumber !== (company.taxNumber ?? '')

  function submit(event: FormEvent) {
    event.preventDefault()
    save.mutate({ name: name.trim(), taxNumber })
  }

  return (
    <form onSubmit={submit}>
      <h2>Kurum bilgileri</h2>
      {!company.taxNumber && (
        <p className="notice">
          VKN / TCKN eksik. Girerseniz kurumunuz için yanlışlıkla ikinci bir hesap açılamaz.
        </p>
      )}
      <div className="settings-fields">
        <Field label="Kurum unvanı">
          <input
            autoComplete="organization"
            required
            maxLength={255}
            value={name}
            onChange={(event) => setName(event.target.value)}
          />
        </Field>
        <Field label="VKN / TCKN">
          <TaxNumberInput value={taxNumber} onChange={setTaxNumber} />
        </Field>
      </div>
      <Result
        error={save.error}
        success={save.isSuccess && !dirty && 'Kurum bilgileri kaydedildi.'}
      />
      <button className="button primary" disabled={!dirty || save.isPending}>
        Kaydet
      </button>
    </form>
  )
}
