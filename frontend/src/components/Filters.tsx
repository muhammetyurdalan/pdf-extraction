import { type FormEvent, type ReactNode, useState } from 'react'
import { formatDate, formatMoney, parseMoney } from '../text'
import { CheckIcon, CloseIcon } from './icons'
import { Popover } from './Popover'

interface PillProps {
  label: string
  /** Text of the current choice; without one the pill says "Tümü" */
  value?: string
  onClear: () => void
  children: (close: () => void) => ReactNode
}

function Pill({ label, value, onClear, children }: PillProps) {
  return (
    <span className="pill">
      <Popover
        className="pill-main"
        label={
          <>
            {label}: <b>{value ?? 'Tümü'}</b>
          </>
        }
      >
        {children}
      </Popover>
      {value && (
        <button
          type="button"
          className="pill-clear"
          aria-label={`${label} filtresini kaldır`}
          onClick={onClear}
        >
          <CloseIcon size={14} />
        </button>
      )}
    </span>
  )
}

export interface Option {
  value: string
  label: string
  hint?: string
}

export function ChoiceFilter(props: {
  label: string
  options: Option[]
  value: string
  onChange: (value: string) => void
}) {
  const { label, options, value, onChange } = props
  return (
    <Pill
      label={label}
      value={options.find((option) => option.value === value)?.label}
      onClear={() => onChange('')}
    >
      {(close) =>
        [{ value: '', label: 'Tümü' }, ...options].map((option) => (
          <button
            key={option.value}
            type="button"
            className="option"
            aria-pressed={option.value === value}
            onClick={() => {
              onChange(option.value)
              close()
            }}
          >
            {option.label}
            {option.value === value && <CheckIcon size={16} />}
          </button>
        ))
      }
    </Pill>
  )
}

export function MultiFilter(props: {
  label: string
  options: Option[]
  value: string[]
  onChange: (value: string[]) => void
}) {
  const { label, options, value, onChange } = props
  const [query, setQuery] = useState('')
  const first = options.find((option) => option.value === value[0])?.label ?? value[0]
  const needle = query.trim().toLocaleLowerCase('tr')
  const matches = options.filter((option) =>
    `${option.label} ${option.hint ?? ''}`.toLocaleLowerCase('tr').includes(needle),
  )
  return (
    <Pill
      label={label}
      value={value.length > 1 ? `${first} +${value.length - 1}` : first}
      onClear={() => onChange([])}
    >
      {() => (
        <>
          {options.length > 8 && (
            <input
              type="search"
              aria-label={`${label} ara`}
              placeholder="Ara"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          )}
          <div className="options">
            {matches.map((option) => (
              <label key={option.value} className="option">
                <input
                  type="checkbox"
                  checked={value.includes(option.value)}
                  onChange={(event) =>
                    onChange(
                      event.target.checked
                        ? [...value, option.value]
                        : value.filter((item) => item !== option.value),
                    )
                  }
                />
                <span>
                  {option.label}
                  {option.hint && <small>{option.hint}</small>}
                </span>
              </label>
            ))}
            {!matches.length && <p className="muted option">Sonuç yok</p>}
          </div>
        </>
      )}
    </Pill>
  )
}

function rangeText(from: string, to: string, format: (value: string) => string) {
  if (from && to) return from === to ? format(from) : `${format(from)} – ${format(to)}`
  if (from) return `${format(from)} ve sonrası`
  return to ? `${format(to)} ve öncesi` : undefined
}

const iso = (date: Date) =>
  [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, '0'),
    String(date.getDate()).padStart(2, '0'),
  ].join('-')

function presets(): [string, string, string][] {
  const now = new Date()
  const year = now.getFullYear()
  const month = now.getMonth()
  return [
    ['Bu ay', iso(new Date(year, month, 1)), iso(new Date(year, month + 1, 0))],
    ['Geçen ay', iso(new Date(year, month - 1, 1)), iso(new Date(year, month, 0))],
    ['Bu yıl', iso(new Date(year, 0, 1)), iso(new Date(year, 11, 31))],
    ['Geçen yıl', iso(new Date(year - 1, 0, 1)), iso(new Date(year - 1, 11, 31))],
  ]
}

interface RangeProps {
  label: string
  from: string
  to: string
  onChange: (from: string, to: string) => void
}

export function DateFilter({ label, from, to, onChange }: RangeProps) {
  return (
    <Pill label={label} value={rangeText(from, to, formatDate)} onClear={() => onChange('', '')}>
      {(close) => (
        <RangeForm
          from={from}
          to={to}
          type="date"
          onSubmit={(start, end) => {
            onChange(start, end)
            close()
          }}
        >
          <div className="presets">
            {presets().map(([name, start, end]) => (
              <button
                key={name}
                type="button"
                className="preset"
                onClick={() => {
                  onChange(start, end)
                  close()
                }}
              >
                {name}
              </button>
            ))}
          </div>
        </RangeForm>
      )}
    </Pill>
  )
}

export function AmountFilter({ label, from, to, onChange }: RangeProps) {
  const format = (value: string) => formatMoney(value)
  return (
    <Pill label={label} value={rangeText(from, to, format)} onClear={() => onChange('', '')}>
      {(close) => (
        <RangeForm
          from={from && formatMoney(from)}
          to={to && formatMoney(to)}
          type="text"
          onSubmit={(start, end) => {
            onChange(start, end)
            close()
          }}
        />
      )}
    </Pill>
  )
}

function RangeForm(props: {
  from: string
  to: string
  type: 'date' | 'text'
  onSubmit: (from: string, to: string) => void
  children?: ReactNode
}) {
  const [from, setFrom] = useState(props.from)
  const [to, setTo] = useState(props.to)
  const [error, setError] = useState('')
  const amount = props.type === 'text'

  function submit(event: FormEvent) {
    event.preventDefault()
    const start = amount && from ? parseMoney(from) : from
    const end = amount && to ? parseMoney(to) : to
    if (start === null || end === null) return setError('Tutarı 1.234,56 biçiminde girin.')
    if (start && end && (amount ? Number(start) > Number(end) : start > end)) {
      return setError('Başlangıç bitişten büyük olamaz.')
    }
    props.onSubmit(start, end)
  }

  const input = (label: string, value: string, change: (value: string) => void) => (
    <label className="field">
      <span>{label}</span>
      <input
        type={props.type}
        inputMode={amount ? 'decimal' : undefined}
        placeholder={amount ? '0,00' : undefined}
        value={value}
        onChange={(event) => change(event.target.value)}
      />
    </label>
  )
  return (
    <form className="range" onSubmit={submit}>
      {props.children}
      <div className="range-fields">
        {input(amount ? 'En az (TL)' : 'Başlangıç', from, setFrom)}
        {input(amount ? 'En çok (TL)' : 'Bitiş', to, setTo)}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="button primary">Uygula</button>
    </form>
  )
}
