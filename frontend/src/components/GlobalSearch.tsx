import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { api } from '../api'
import { fold, formatDate, formatMoney } from '../text'
import { SearchIcon } from './icons'

const MIN_LENGTH = 2
const LIMIT = 5

interface Hit {
  key: string
  label: string
  detail: string
  to: string
}

/**
 * Search in the top bar over invoices, sellers and (for admins) users. On phones a button lays the
 * box over the bar.
 */
export function GlobalSearch({ isAdmin }: { isAdmin: boolean }) {
  const navigate = useNavigate()
  const id = useId()
  const input = useRef<HTMLInputElement>(null)
  const [text, setText] = useState('')
  const [term, setTerm] = useState('')
  const [open, setOpen] = useState(false)
  const [phoneOpen, setPhoneOpen] = useState(false)
  const [active, setActive] = useState(0)

  useEffect(() => {
    const timer = setTimeout(() => {
      setTerm(text.trim())
      setActive(0)
    }, 250)
    return () => clearTimeout(timer)
  }, [text])
  useEffect(() => {
    if (phoneOpen) input.current?.focus()
  }, [phoneOpen])

  const ready = text.trim().length >= MIN_LENGTH && term.length >= MIN_LENGTH
  const vats = useQuery({
    queryKey: ['search', term],
    queryFn: () =>
      api.vats({
        filters: { search: term },
        ordering: [{ invoiceDate: 'DESC_NULLS_LAST' }, { id: 'DESC_NULLS_LAST' }],
        pagination: { offset: 0, limit: LIMIT },
      }),
    enabled: ready,
    placeholderData: keepPreviousData,
  })
  const sellers = useQuery({ queryKey: ['sellers'], queryFn: api.sellers, enabled: ready })
  const users = useQuery({ queryKey: ['users'], queryFn: api.users, enabled: ready && isAdmin })

  const matches = (...values: string[]) => values.some((value) => fold(value).includes(fold(term)))
  const sections: { title: string; hits: Hit[] }[] = [
    {
      title: 'Faturalar',
      hits: (vats.data?.vats ?? []).map((vat) => ({
        key: `vat-${vat.id}`,
        label: vat.invoiceNumber || 'Numarasız fatura',
        detail: [
          vat.sellerName,
          formatDate(vat.invoiceDate),
          vat.netAmount && `${formatMoney(vat.netAmount)} TL`,
        ]
          .filter(Boolean)
          .join(' · '),
        to: `/?${new URLSearchParams({ ara: vat.invoiceNumber || vat.sellerName || term })}`,
      })),
    },
    {
      title: 'Satıcılar',
      hits: (sellers.data ?? [])
        .filter(({ name, taxNumber }) => taxNumber && matches(name, taxNumber))
        .slice(0, LIMIT)
        .map(({ name, taxNumber }) => ({
          key: `seller-${taxNumber}`,
          label: name || taxNumber,
          detail: taxNumber,
          to: `/?${new URLSearchParams({ satici: taxNumber })}`,
        })),
    },
    {
      title: 'Kullanıcılar',
      hits: (isAdmin ? (users.data ?? []) : [])
        .filter(({ name, email }) => matches(name, email))
        .slice(0, LIMIT)
        .map(({ id, name, email }) => ({
          key: `user-${id}`,
          label: name.trim() || email,
          detail: email,
          to: `/ayarlar/kullanicilar?${new URLSearchParams({ ara: email })}`,
        })),
    },
  ].filter((section) => section.hits.length > 0)
  const hits = sections.flatMap((section) => section.hits)
  const shown = open && ready && (vats.isSuccess || vats.isError)
  const label = isAdmin ? 'Fatura, satıcı, kullanıcı ara' : 'Fatura, satıcı ara'

  function close() {
    setOpen(false)
    setPhoneOpen(false)
  }

  function go(hit: Hit | undefined) {
    if (!hit) return
    navigate(hit.to)
    setText('')
    close()
    input.current?.blur()
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      close()
      input.current?.blur()
    } else if (event.key === 'Enter') {
      event.preventDefault()
      // Not yet the results of what was typed
      if (shown && term === text.trim() && !vats.isPlaceholderData) go(hits[active])
    } else if ((event.key === 'ArrowDown' || event.key === 'ArrowUp') && hits.length) {
      event.preventDefault()
      const step = event.key === 'ArrowDown' ? 1 : -1
      const next = (active + step + hits.length) % hits.length
      setActive(next)
      document.getElementById(`${id}-${next}`)?.scrollIntoView({ block: 'nearest' })
    }
  }

  return (
    <>
      <button
        type="button"
        className="bar-button search-toggle"
        aria-label={label}
        onClick={() => setPhoneOpen(true)}
      >
        <SearchIcon size={19} />
      </button>
      <search className="bar-search" data-open={phoneOpen || undefined}>
        <SearchIcon size={16} />
        <input
          ref={input}
          type="search"
          role="combobox"
          aria-label={label}
          aria-expanded={shown}
          aria-controls={`${id}-list`}
          aria-activedescendant={shown && hits.length ? `${id}-${active}` : undefined}
          aria-autocomplete="list"
          autoComplete="off"
          placeholder={label}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setOpen(true)
          }}
          onFocus={() => setOpen(true)}
          onBlur={close}
          onKeyDown={onKeyDown}
        />
        {shown && (
          // Keeps the focus in the box, so that a click is not lost to the blur
          <div className="bar-results" onMouseDown={(event) => event.preventDefault()}>
            <div id={`${id}-list`} role="listbox" aria-label="Arama sonuçları">
              {sections.map((section) => (
                <div key={section.title} role="group" aria-label={section.title}>
                  <p aria-hidden="true">{section.title}</p>
                  {section.hits.map((hit) => {
                    const index = hits.indexOf(hit)
                    return (
                      <div
                        key={hit.key}
                        id={`${id}-${index}`}
                        role="option"
                        aria-selected={index === active}
                        onMouseEnter={() => setActive(index)}
                        onClick={() => go(hit)}
                      >
                        <span>{hit.label}</span>
                        <small>{hit.detail}</small>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
            {hits.length === 0 && (
              <p role="status">
                {vats.isError ? 'Arama yapılamadı. Tekrar deneyin.' : 'Eşleşen sonuç yok'}
              </p>
            )}
          </div>
        )}
      </search>
    </>
  )
}
