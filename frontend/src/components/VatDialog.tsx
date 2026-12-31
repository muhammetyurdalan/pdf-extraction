import { useMutation } from '@tanstack/react-query'
import { type InputHTMLAttributes, useState } from 'react'
import { api, type Vat, type VatInput } from '../api'
import { formatMoney, parseMoney } from '../text'
import { Field, FormDialog } from './Dialog'

const EMPTY: VatInput = {
  invoiceDate: '',
  invoiceSeries: '',
  invoiceNumber: '',
  sellerName: '',
  sellerTaxNumber: '',
  goodsDescription: '',
  goodsQuantity: '',
  netAmount: '',
  vatAmount: '',
  nonWithheldVatAmount: '',
  withheldVatAmount: '0',
  deductedVatAmount: '',
  customsNumber: '',
  period: '',
}
const MISSING_KEYS: (keyof VatInput)[] = [
  'invoiceDate',
  'invoiceNumber',
  'sellerName',
  'sellerTaxNumber',
  'netAmount',
  'vatAmount',
  'nonWithheldVatAmount',
  'deductedVatAmount',
  'period',
  'goodsDescription',
  'goodsQuantity',
]

export const isIncomplete = (vat: Vat) => MISSING_KEYS.some((key) => !vat[key])

const AMOUNTS = [
  'netAmount',
  'vatAmount',
  'withheldVatAmount',
  'nonWithheldVatAmount',
  'deductedVatAmount',
] as const

function toForm(vat?: Vat) {
  const form = { ...EMPTY }
  if (vat) for (const key of Object.keys(EMPTY) as (keyof VatInput)[]) form[key] = vat[key] ?? ''
  for (const key of AMOUNTS) if (form[key]) form[key] = formatMoney(form[key])
  return form
}

interface Props {
  vat?: Vat
  onSaved?: (vat: Vat) => void
  onClose: () => void
}

export function VatDialog({ vat, onSaved, onClose }: Props) {
  const [form, setForm] = useState(() => toForm(vat))
  const save = useMutation({
    mutationFn: (data: VatInput) =>
      vat
        ? api.updateVat({
            ...data,
            id: vat.id,
            // Still unknown values of an incomplete record are sent as null
            invoiceDate: data.invoiceDate || null,
            netAmount: data.netAmount || null,
            vatAmount: data.vatAmount || null,
            nonWithheldVatAmount: data.nonWithheldVatAmount || null,
            deductedVatAmount: data.deductedVatAmount || null,
          })
        : api.createVat(data),
    onSuccess: (saved) => {
      onSaved?.(saved)
      onClose()
    },
  })

  // A value that was missing in the invoice may be left for later
  const isMissing = (key: keyof VatInput) => Boolean(vat) && !vat![key]

  function change(key: keyof VatInput, value: string) {
    const next = { ...form, [key]: value }
    if (key === 'invoiceDate' && (!vat || !vat.period) && /^20/.test(value)) {
      next.period = value.slice(0, 7).replace('-', '')
    }
    if (key === 'vatAmount' || key === 'withheldVatAmount') {
      const total = parseMoney(next.vatAmount)
      const withheld = parseMoney(next.withheldVatAmount || '0')
      if (total !== null && withheld !== null && Number(withheld) <= Number(total)) {
        next.nonWithheldVatAmount = formatMoney(String(Number(total) - Number(withheld)))
        next.deductedVatAmount = formatMoney(total)
      }
    }
    setForm(next)
  }

  const input = (key: keyof VatInput, props: InputHTMLAttributes<HTMLInputElement> = {}) => (
    <input
      value={form[key]}
      onChange={(event) => change(key, event.target.value)}
      {...props}
      required={props.required && !isMissing(key)}
      className={`${props.className ?? ''} ${isMissing(key) && !form[key] && props.required ? 'missing' : ''}`}
    />
  )
  const amount = (key: (typeof AMOUNTS)[number]) =>
    input(key, {
      inputMode: 'decimal',
      className: 'number',
      required: true,
      onChange: (event) => {
        event.target.setCustomValidity(
          event.target.value && parseMoney(event.target.value) === null ? 'Tutarı 1.234,56 biçiminde girin' : '',
        )
        change(key, event.target.value)
      },
    })

  function submit() {
    const data = { ...form }
    for (const key of AMOUNTS) data[key] = parseMoney(form[key]) ?? ''
    save.mutate(data)
  }

  return (
    <FormDialog
      wide
      title={vat ? 'Kaydı düzenle' : 'Fatura ekle'}
      submitLabel={vat ? 'Değişiklikleri kaydet' : 'Faturayı ekle'}
      pending={save.isPending}
      error={save.error}
      onSubmit={submit}
      onClose={onClose}
    >
      {vat && isIncomplete(vat) && (
        <p className="notice span">
          Bu kayıtta eksik bilgi var. İşaretli alanları doldurup kaydedin.
        </p>
      )}
      <Field label="Fatura tarihi">{input('invoiceDate', { type: 'date', required: true })}</Field>
      <Field label="KDV dönemi">
        <input
          type="month"
          required={!isMissing('period')}
          className={isMissing('period') && !form.period ? 'missing' : undefined}
          value={form.period && `${form.period.slice(0, 4)}-${form.period.slice(4)}`}
          onChange={(event) => change('period', event.target.value.replace('-', ''))}
        />
      </Field>
      <Field label="Fatura no">{input('invoiceNumber', { required: true, maxLength: 30 })}</Field>
      <Field label="Seri" hint="e-Faturada boş kalır">
        {input('invoiceSeries', { maxLength: 10 })}
      </Field>
      <Field label="Satıcı unvanı" span>
        {input('sellerName', { required: true, maxLength: 255 })}
      </Field>
      <Field label="Satıcı VKN / TCKN">
        {input('sellerTaxNumber', {
          required: true,
          inputMode: 'numeric',
          pattern: '\\d{10,11}',
          title: '10 haneli VKN veya 11 haneli TCKN',
        })}
      </Field>
      <Field label="GGB tescil no" hint="Yalnızca ithalatta">
        {input('customsNumber', { maxLength: 50 })}
      </Field>
      <Field label="Mal / hizmet cinsi" hint="Excel’e ilk 100 karakter yazılır" span>
        <textarea
          rows={3}
          className={isMissing('goodsDescription') && !form.goodsDescription ? 'missing' : undefined}
          value={form.goodsDescription}
          onChange={(event) => change('goodsDescription', event.target.value)}
        />
      </Field>
      <Field label="Miktar" hint="Excel’e ilk 70 karakter yazılır" span>
        {input('goodsQuantity', {
          className: isMissing('goodsQuantity') && !form.goodsQuantity ? 'missing' : '',
        })}
      </Field>
      <Field label="KDV hariç tutar (TL)">{amount('netAmount')}</Field>
      <Field label="KDV (TL)">{amount('vatAmount')}</Field>
      <Field label="2 No’lu beyannamede ödenen KDV (TL)">{amount('withheldVatAmount')}</Field>
      <Field label="Tevkifata tabi olmayan KDV (TL)">{amount('nonWithheldVatAmount')}</Field>
      <Field label="Toplam indirilen KDV (TL)">{amount('deductedVatAmount')}</Field>
    </FormDialog>
  )
}
