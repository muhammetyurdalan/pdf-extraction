import { keepPreviousData, useMutation, useQuery } from '@tanstack/react-query'
import { type MouseEvent, type ReactNode, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router'
import { api, type Direction, type Totals, type Vat, type VatFilters } from '../api'
import { FormDialog } from '../components/Dialog'
import { AmountFilter, ChoiceFilter, DateFilter, MultiFilter } from '../components/Filters'
import {
  ArrowDownIcon,
  ChevronIcon,
  CloseIcon,
  ColumnsIcon,
  DotsIcon,
  DownloadIcon,
  EyeIcon,
  FileIcon,
  FilterIcon,
  PencilIcon,
  PlusIcon,
  TrashIcon,
  UploadIcon,
} from '../components/icons'
import { Popover } from '../components/Popover'
import { UploadDialog, type UploadResult } from '../components/UploadDialog'
import { VatDetails } from '../components/VatDetails'
import { isIncomplete, VatDialog } from '../components/VatDialog'
import { formatDate, formatMoney, formatPeriod, getErrorText } from '../text'

const PAGE_SIZES = [10, 25, 50, 100]

interface Column {
  key: string
  label: string
  title?: string
  /** Sortable; the value is the first direction */
  order?: 'ASC' | 'DESC'
  total?: keyof Totals
  className?: string
  /** Not shown until the user picks it */
  optional?: boolean
  cell: (row: Vat) => ReactNode
}

const money = (key: keyof Totals, label: string, title?: string): Column => ({
  key,
  label,
  title,
  order: 'DESC',
  total: key,
  className: 'number',
  cell: (row) => formatMoney(row[key]),
})

const COLUMNS: Column[] = [
  { key: 'invoiceDate', label: 'Tarih', order: 'DESC', cell: (row) => formatDate(row.invoiceDate) },
  {
    key: 'invoiceNumber',
    label: 'Fatura no',
    order: 'ASC',
    cell: (row) => [row.invoiceSeries, row.invoiceNumber].filter(Boolean).join(' '),
  },
  {
    key: 'sellerName',
    label: 'Satıcı',
    order: 'ASC',
    className: 'text strong',
    cell: (row) => row.sellerName && <span title={row.sellerName}>{row.sellerName}</span>,
  },
  { key: 'sellerTaxNumber', label: 'VKN / TCKN', order: 'ASC', cell: (row) => row.sellerTaxNumber },
  {
    key: 'goodsDescription',
    label: 'Mal / hizmet',
    className: 'text',
    cell: (row) =>
      row.goodsDescription && <span title={row.goodsDescription}>{row.goodsDescription}</span>,
  },
  {
    key: 'goodsQuantity',
    label: 'Miktar',
    className: 'text',
    optional: true,
    cell: (row) => row.goodsQuantity && <span title={row.goodsQuantity}>{row.goodsQuantity}</span>,
  },
  money('netAmount', 'KDV hariç'),
  money('vatAmount', 'KDV'),
  {
    ...money('nonWithheldVatAmount', 'Tevkifatsız', 'Tevkifata tabi olmayan ve bu dönemde indirilen KDV'),
    optional: true,
  },
  money('withheldVatAmount', '2 No’lu', '2 No’lu beyannamede ödenen KDV'),
  money('deductedVatAmount', 'İndirilen', 'Toplam indirilen KDV'),
  { key: 'customsNumber', label: 'GGB tescil no', optional: true, cell: (row) => row.customsNumber },
  {
    key: 'period',
    label: 'Dönem',
    order: 'DESC',
    cell: (row) => row.period && `${row.period.slice(4)}.${row.period.slice(0, 4)}`,
  },
  {
    key: 'status',
    label: 'Durum',
    cell: (row) =>
      isIncomplete(row) ? (
        <span className="badge orange">Eksik</span>
      ) : (
        <span className="badge green">Tam</span>
      ),
  },
]
const DEFAULT_COLUMNS = COLUMNS.filter((column) => !column.optional).map((column) => column.key)

/** A display preference that is kept in this browser. */
function usePreference<T>(key: string, initial: T, isValid: (value: T) => boolean) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = JSON.parse(localStorage.getItem(key) ?? 'null')
      return stored !== null && isValid(stored) ? stored : initial
    } catch {
      return initial
    }
  })
  const save = (next: T) => {
    setValue(next)
    try {
      localStorage.setItem(key, JSON.stringify(next))
    } catch {
      // Storage may be blocked; the choice then lasts until the page is closed
    }
  }
  return [value, save] as const
}

function download({ name, content }: { name: string; content: string }) {
  const bytes = Uint8Array.from(atob(content), (char) => char.charCodeAt(0))
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/vnd.ms-excel' }))
  const link = document.createElement('a')
  link.href = url
  link.download = name
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

/** First, last and the pages around the current one; 0 stands for a gap. */
function getPages(page: number, count: number) {
  const pages = [...new Set([1, page - 1, page, page + 1, count])]
    .filter((value) => value >= 1 && value <= count)
    .sort((a, b) => a - b)
  return pages.flatMap((value, i) => (i && value - pages[i - 1]! > 1 ? [0, value] : [value]))
}

/** Adds up in kuruş, because decimal fractions are not exact in JavaScript. */
const sumOf = (rows: Vat[], key: keyof Totals) =>
  String(rows.reduce((sum, row) => sum + Math.round(Number(row[key] ?? 0) * 100), 0) / 100)

const FILTER_PARAMS = [
  'tarih-bas', 'tarih-bit', 'donem', 'satici', 'tutar-min', 'tutar-max',
  'kdv-min', 'kdv-max', 'tevkifat', 'durum',
]

function readFilters(params: URLSearchParams) {
  const get = (key: string, pattern: RegExp) => {
    const value = params.get(key) ?? ''
    return pattern.test(value) ? value : ''
  }
  const list = (key: string) => (params.get(key) ?? '').split(',').filter(Boolean)
  const day = /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/
  const amount = /^\d+(\.\d{1,2})?$/
  return {
    search: params.get('ara') ?? '',
    dateFrom: get('tarih-bas', day),
    dateTo: get('tarih-bit', day),
    periods: list('donem'),
    sellers: list('satici'),
    netFrom: get('tutar-min', amount),
    netTo: get('tutar-max', amount),
    vatFrom: get('kdv-min', amount),
    vatTo: get('kdv-max', amount),
    withheld: get('tevkifat', /^(var|yok)$/),
    status: get('durum', /^(tam|eksik)$/),
  }
}

const range = (gte: string, lte: string) =>
  gte || lte ? { ...(gte && { gte }), ...(lte && { lte }) } : undefined

export function VatsPage({ canDelete }: { canDelete: boolean }) {
  const [params, setParams] = useSearchParams()
  const chosen = readFilters(params)
  const { search } = chosen
  const page = Math.max(1, Math.floor(Number(params.get('sayfa'))) || 1)
  const [pageSize, setPageSize] = usePreference('vats:pageSize', 10, (value) =>
    PAGE_SIZES.includes(value),
  )
  const [visible, setVisible] = usePreference('vats:columns', DEFAULT_COLUMNS, Array.isArray)
  const [requestedKey, requestedDirection] = (params.get('sirala') ?? '').split('-')
  // Newest invoice first, unless the user sorts by something else
  const orderKey =
    COLUMNS.find(({ key, order }) => order && key === requestedKey)?.key ?? 'invoiceDate'
  const direction = requestedDirection === 'ASC' ? 'ASC' : 'DESC'
  const [searchText, setSearchText] = useState(search)
  const [lastParams, setLastParams] = useState(params)
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [summing, setSumming] = useState(false)
  const [editing, setEditing] = useState<Vat | 'new' | null>(null)
  const [uploading, setUploading] = useState<'pdf' | 'xls' | null>(null)
  const [viewing, setViewing] = useState<Vat | null>(null)
  const [deleting, setDeleting] = useState<string[] | null>(null)
  const [notice, setNotice] = useState<UploadResult | null>(null)

  function select(ids: Iterable<string>) {
    const next = new Set(ids)
    setSelected(next)
    if (!next.size) setSumming(false)
  }

  // The search in the top bar changes the address while this page is open
  if (params.toString() !== lastParams.toString()) {
    setLastParams(params)
    select([])
    if (search !== (lastParams.get('ara') ?? '')) setSearchText(search)
  }

  // Page and selection belong to the previous result once a filter changes
  function update(changes: Record<string, string>) {
    select([])
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        next.delete('sayfa')
        for (const [key, value] of Object.entries(changes)) {
          if (value) next.set(key, value)
          else next.delete(key)
        }
        return next
      },
      { replace: true },
    )
  }
  const clearFilters = () => update(Object.fromEntries(FILTER_PARAMS.map((key) => [key, ''])))

  useEffect(() => {
    if (searchText.trim() === search) return
    const timer = setTimeout(() => update({ ara: searchText.trim() }), 300)
    return () => clearTimeout(timer)
  })

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(null), 10_000)
    return () => clearTimeout(timer)
  }, [notice])

  const filters: VatFilters = {
    search: search || undefined,
    invoiceDate: range(chosen.dateFrom, chosen.dateTo),
    period: chosen.periods.length ? { inList: chosen.periods } : undefined,
    sellerTaxNumber: chosen.sellers.length ? { inList: chosen.sellers } : undefined,
    netAmount: range(chosen.netFrom, chosen.netTo),
    vatAmount: range(chosen.vatFrom, chosen.vatTo),
    withheld: chosen.withheld ? chosen.withheld === 'var' : undefined,
    incomplete: chosen.status ? chosen.status === 'eksik' : undefined,
  }
  const filtered = FILTER_PARAMS.some((key) => params.get(key))
  const variables = {
    filters,
    ordering: [
      { [orderKey]: `${direction}_NULLS_LAST` as Direction },
      { id: `${direction}_NULLS_LAST` as Direction },
    ],
    pagination: { offset: (page - 1) * pageSize, limit: pageSize },
  }
  const periods = useQuery({ queryKey: ['periods'], queryFn: api.periods })
  const sellers = useQuery({ queryKey: ['sellers'], queryFn: api.sellers })
  const vats = useQuery({
    queryKey: ['vats', variables],
    queryFn: () => api.vats(variables),
    placeholderData: keepPreviousData,
  })
  const exporting = useMutation({
    mutationFn: () => api.exportVats(filters),
    onSuccess: download,
  })
  const remove = useMutation({
    mutationFn: api.deleteVats,
    onSuccess: (_, ids) => {
      select([...selected].filter((id) => !ids.includes(id)))
      setDeleting(null)
    },
  })

  const rows = vats.data?.vats ?? []
  const count = vats.data?.count ?? 0
  const totals = vats.data?.totals
  const pageCount = Math.max(1, Math.ceil(count / pageSize))
  const allSelected = rows.length > 0 && rows.every((row) => selected.has(row.id))
  const selectedRows = rows.filter((row) => selected.has(row.id))
  const deletingRow = deleting?.length === 1 && rows.find((row) => row.id === deleting[0])
  const columns = COLUMNS.filter((column) => visible.includes(column.key))
  const firstTotal = columns.findIndex((column) => column.total)

  // Deleting the last rows can leave the user on a page that no longer exists
  useEffect(() => {
    if (vats.isSuccess && !vats.isPlaceholderData && page > pageCount) {
      update({ sayfa: pageCount > 1 ? String(pageCount) : '' })
    }
  })

  function toggle(id: string) {
    const next = new Set(selected)
    if (!next.delete(id)) next.add(id)
    select(next)
  }

  function sort({ key, order }: Column) {
    const active = key === orderKey
    const next = active ? (direction === 'ASC' ? 'DESC' : 'ASC') : order
    update({ sirala: `${key}-${next}` })
  }

  function askDelete(ids: string[]) {
    remove.reset()
    setDeleting(ids)
  }

  function openRow(event: MouseEvent, row: Vat) {
    // Checkboxes and the row menu have their own job, and selecting text is not a click
    if ((event.target as Element).closest('.check, .row-menu') || getSelection()?.toString()) return
    setEditing(row)
  }

  return (
    <div className="page">
      <h1 className="visually-hidden">İndirilecek KDV listesi</h1>
      <div className="commands">
        <Popover
          className="command"
          label={
            <>
              <PlusIcon /> Ekle
            </>
          }
        >
          {(close) => (
            <>
              <button
                type="button"
                className="option menu"
                onClick={() => {
                  close()
                  setEditing('new')
                }}
              >
                <PencilIcon />
                <span>
                  Manuel<small>Bilgileri formdan girin</small>
                </span>
              </button>
              <button
                type="button"
                className="option menu"
                onClick={() => {
                  close()
                  setUploading('pdf')
                }}
              >
                <FileIcon />
                <span>
                  Faturadan yükle<small>PDF faturadan okunsun</small>
                </span>
              </button>
            </>
          )}
        </Popover>
        <button type="button" className="command" onClick={() => setUploading('xls')}>
          <UploadIcon /> Excel’den içe aktar
        </button>
        <button
          type="button"
          className="command"
          disabled={!count || exporting.isPending}
          onClick={() => exporting.mutate()}
        >
          <DownloadIcon /> {exporting.isPending ? 'Hazırlanıyor…' : 'Excel’e aktar'}
        </button>
        <Popover
          className="command"
          label={
            <>
              <ColumnsIcon /> Sütunları düzenle
            </>
          }
        >
          {() => (
            <>
              {COLUMNS.map(({ key, label }) => (
                <label key={key} className="option">
                  <input
                    type="checkbox"
                    checked={visible.includes(key)}
                    // A table without columns cannot be used
                    disabled={columns.length === 1 && visible.includes(key)}
                    onChange={(event) =>
                      setVisible(
                        event.target.checked ? [...visible, key] : visible.filter((k) => k !== key),
                      )
                    }
                  />
                  {label}
                </label>
              ))}
              <button type="button" className="text-button" onClick={() => setVisible(DEFAULT_COLUMNS)}>
                Varsayılana dön
              </button>
            </>
          )}
        </Popover>
      </div>

      <div className="filterbar">
        <label className="search">
          <FilterIcon />
          <input
            type="search"
            aria-label="Ara"
            placeholder="Fatura no, satıcı, VKN veya mal"
            value={searchText}
            onChange={(event) => setSearchText(event.target.value)}
          />
        </label>
        <DateFilter
          label="Fatura tarihi"
          from={chosen.dateFrom}
          to={chosen.dateTo}
          onChange={(from, to) => update({ 'tarih-bas': from, 'tarih-bit': to })}
        />
        <MultiFilter
          label="Dönem"
          options={(periods.data ?? []).map((value) => ({ value, label: formatPeriod(value) }))}
          value={chosen.periods}
          onChange={(value) => update({ donem: value.join(',') })}
        />
        <MultiFilter
          label="Satıcı"
          options={(sellers.data ?? []).map(({ name, taxNumber }) => ({
            value: taxNumber,
            label: name || taxNumber,
            hint: taxNumber,
          }))}
          value={chosen.sellers}
          onChange={(value) => update({ satici: value.join(',') })}
        />
        <AmountFilter
          label="KDV hariç"
          from={chosen.netFrom}
          to={chosen.netTo}
          onChange={(from, to) => update({ 'tutar-min': from, 'tutar-max': to })}
        />
        <AmountFilter
          label="KDV"
          from={chosen.vatFrom}
          to={chosen.vatTo}
          onChange={(from, to) => update({ 'kdv-min': from, 'kdv-max': to })}
        />
        <ChoiceFilter
          label="Tevkifat"
          options={[
            { value: 'var', label: 'Var' },
            { value: 'yok', label: 'Yok' },
          ]}
          value={chosen.withheld}
          onChange={(value) => update({ tevkifat: value })}
        />
        <ChoiceFilter
          label="Durum"
          options={[
            { value: 'tam', label: 'Tam' },
            { value: 'eksik', label: 'Eksik' },
          ]}
          value={chosen.status}
          onChange={(value) => update({ durum: value })}
        />
        {filtered && (
          <button type="button" className="text-button" onClick={clearFilters}>
            Filtreleri temizle
          </button>
        )}
      </div>

      {(vats.error ?? exporting.error) && (
        <p className="error" role="alert">
          {getErrorText(vats.error ?? exporting.error)}
        </p>
      )}

      {selected.size > 0 && (
        <div className="selection">
          <span>{selected.size} kayıt seçildi</span>
          {canDelete && (
            <button type="button" className="command danger" onClick={() => askDelete([...selected])}>
              <TrashIcon /> Sil
            </button>
          )}
          <label className="command">
            <input
              type="checkbox"
              checked={summing}
              onChange={(event) => setSumming(event.target.checked)}
            />
            Seçililerden toplam hesapla
          </label>
          <button type="button" className="text-button" onClick={() => select([])}>
            Seçimleri kaldır
          </button>
        </div>
      )}

      <div className="table-wrap" aria-busy={vats.isFetching}>
        <table className="vats">
          <thead>
            <tr>
              <th className="check">
                <input
                  type="checkbox"
                  aria-label="Bu sayfadaki tüm kayıtları seç"
                  checked={allSelected}
                  onChange={() => select(allSelected ? [] : rows.map((row) => row.id))}
                />
              </th>
              {columns.map((column) => {
                const active = column.key === orderKey
                return (
                  <th
                    key={column.key}
                    title={column.title}
                    className={column.total && 'number'}
                    aria-sort={
                      active ? (direction === 'ASC' ? 'ascending' : 'descending') : undefined
                    }
                  >
                    {column.order ? (
                      <button
                        type="button"
                        className="sort"
                        data-ascending={(active ? direction : column.order) === 'ASC' || undefined}
                        onClick={() => sort(column)}
                      >
                        {column.label}
                        <ArrowDownIcon size={15} />
                      </button>
                    ) : (
                      column.label
                    )}
                  </th>
                )
              })}
              <th className="row-menu">
                <span className="visually-hidden">İşlemler</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id}
                className={selected.has(row.id) ? 'selected' : undefined}
                onClick={(event) => openRow(event, row)}
              >
                <td className="check">
                  <input
                    type="checkbox"
                    aria-label={`${row.invoiceNumber || row.sellerName || 'Numarasız'} kaydını seç`}
                    checked={selected.has(row.id)}
                    onChange={() => toggle(row.id)}
                  />
                </td>
                {columns.map((column, index) => (
                  <td key={column.key} className={column.className}>
                    {index === 0 ? (
                      // The whole row opens the record; this button is for the keyboard
                      <button type="button" className="row-open" aria-label="Kaydı düzenle">
                        {column.cell(row) || '—'}
                      </button>
                    ) : (
                      column.cell(row) || '—'
                    )}
                  </td>
                ))}
                <td className="row-menu">
                  <Popover
                    className="icon-button"
                    ariaLabel={`${row.invoiceNumber || row.sellerName || 'Numarasız'} kaydının işlemleri`}
                    align="end"
                    panelClassName="row-menu-panel"
                    label={<DotsIcon />}
                  >
                    {(close) => (
                      <>
                        <button
                          type="button"
                          className="option menu"
                          onClick={() => {
                            close()
                            setViewing(row)
                          }}
                        >
                          <EyeIcon /> Görüntüle
                        </button>
                        {canDelete && (
                          <button
                            type="button"
                            className="option menu danger"
                            onClick={() => {
                              close()
                              askDelete([row.id])
                            }}
                          >
                            <TrashIcon /> Sil
                          </button>
                        )}
                      </>
                    )}
                  </Popover>
                </td>
              </tr>
            ))}
          </tbody>
          {totals && count > 0 && firstTotal >= 0 && (
            <tfoot className={summing ? 'partial' : undefined}>
              <tr>
                <th colSpan={firstTotal + 1} scope="row">
                  {summing ? `Seçili ${selectedRows.length} kaydın toplamı (TL)` : 'Toplam (TL)'}
                </th>
                {columns.slice(firstTotal).map((column) => (
                  <td key={column.key} className="number">
                    {column.total &&
                      formatMoney(
                        summing ? sumOf(selectedRows, column.total) : totals[column.total],
                      )}
                  </td>
                ))}
                <td className="row-menu" />
              </tr>
            </tfoot>
          )}
        </table>
        {vats.isPending && <p className="empty muted">Yükleniyor…</p>}
        {vats.isSuccess && count === 0 && (
          <div className="empty">
            <h2>{filtered || search ? 'Eşleşen kayıt yok' : 'Liste henüz boş'}</h2>
            <p className="muted">
              {filtered || search
                ? 'Aramayı veya filtreleri değiştirin.'
                : 'Ekle düğmesiyle ilk faturanızı ekleyin.'}
            </p>
          </div>
        )}
      </div>

      {selected.size > 0 && (
        <div className={summing ? 'selection warning' : 'selection'} role="status">
          <span>
            {!summing
              ? `${selected.size} kayıt seçildi`
              : firstTotal < 0
                ? 'Toplamı görmek için “Sütunları düzenle” ile bir tutar sütunu açın.'
                : `Dikkat: Tablodaki toplam yalnızca seçili ${selectedRows.length} kayda ait, listenin tamamını göstermez.`}
          </span>
          <button type="button" className="text-button" onClick={() => select([])}>
            Seçimleri kaldır
          </button>
        </div>
      )}

      <div className="table-footer">
        <span>
          {count ? `${(page - 1) * pageSize + 1}–${Math.min(page * pageSize, count)}` : 0} / {count}
        </span>
        <label className="page-size">
          Sayfa başına satır
          <select
            value={pageSize}
            onChange={(event) => {
              setPageSize(Number(event.target.value))
              update({})
            }}
          >
            {PAGE_SIZES.map((size) => (
              <option key={size}>{size}</option>
            ))}
          </select>
        </label>
        <nav className="pager" aria-label="Sayfalar">
          <button
            type="button"
            className="previous"
            aria-label="Önceki sayfa"
            disabled={page <= 1}
            onClick={() => update({ sayfa: String(page - 1) })}
          >
            <ChevronIcon size={16} />
          </button>
          {getPages(page, pageCount).map((value, index) =>
            value ? (
              <button
                key={value}
                type="button"
                aria-label={`Sayfa ${value}`}
                aria-current={value === page ? 'page' : undefined}
                onClick={() => update({ sayfa: String(value) })}
              >
                {value}
              </button>
            ) : (
              <span key={`gap-${index}`}>…</span>
            ),
          )}
          <button
            type="button"
            aria-label="Sonraki sayfa"
            disabled={page >= pageCount}
            onClick={() => update({ sayfa: String(page + 1) })}
          >
            <ChevronIcon size={16} />
          </button>
        </nav>
      </div>

      {viewing && (
        <VatDetails
          vat={viewing}
          onEdit={() => {
            setViewing(null)
            setEditing(viewing)
          }}
          onClose={() => setViewing(null)}
        />
      )}
      {editing && (
        <VatDialog
          vat={editing === 'new' ? undefined : editing}
          onSaved={() =>
            setNotice({
              message: editing === 'new' ? 'Kayıt eklendi.' : 'Değişiklikler kaydedildi.',
              incomplete: false,
            })
          }
          onClose={() => setEditing(null)}
        />
      )}
      {uploading && (
        <UploadDialog
          kind={uploading}
          onDone={(result) => {
            setUploading(null)
            setNotice(result)
          }}
          onClose={() => setUploading(null)}
        />
      )}
      {deleting && (
        <FormDialog
          danger
          title={`${deleting.length} kayıt silinsin mi?`}
          submitLabel="Kalıcı olarak sil"
          pending={remove.isPending}
          error={remove.error}
          onSubmit={() => remove.mutate(deleting)}
          onClose={() => setDeleting(null)}
        >
          {deletingRow && (
            <p className="span">
              <strong>
                {[deletingRow.invoiceNumber, deletingRow.sellerName].filter(Boolean).join(' · ')}
              </strong>
            </p>
          )}
          <p className="span">Silinen kayıtlar geri getirilemez.</p>
        </FormDialog>
      )}
      {notice && (
        <div className="toast" role="status">
          <span>{notice.message}</span>
          {notice.incomplete && (
            <button
              type="button"
              className="text-button"
              onClick={() => {
                setNotice(null)
                setSearchText('')
                update({
                  ...Object.fromEntries(FILTER_PARAMS.map((key) => [key, ''])),
                  ara: '',
                  durum: 'eksik',
                })
              }}
            >
              Eksik kayıtları göster
            </button>
          )}
          <button
            type="button"
            className="icon-button"
            aria-label="Bildirimi kapat"
            onClick={() => setNotice(null)}
          >
            <CloseIcon size={14} />
          </button>
        </div>
      )}
    </div>
  )
}
