import { useQueryClient } from '@tanstack/react-query'
import { type DragEvent, useEffect, useRef, useState } from 'react'
import { api, ApiError, type Vat } from '../api'
import { FIELDS, formatDate, formatMoney, formatPeriod, getErrorText, isFormatError, WARNINGS } from '../text'
import { Modal } from './Dialog'
import { FileIcon } from './icons'
import { isIncomplete } from './VatDialog'

const MAX_SIZE = 4 * 1024 * 1024

interface Item {
  id: number
  file: File
  period?: string
  status: 'waiting' | 'reading' | 'done' | 'incomplete' | 'failed' | 'skipped'
  vat?: Vat
  message?: string
  error?: unknown
}

export interface UploadResult {
  message: string
  incomplete: boolean
}

interface Props {
  kind: 'pdf' | 'xls'
  onDone: (result: UploadResult) => void
  onClose: () => void
}

let nextId = 1

export function UploadDialog({ kind, onDone, onClose }: Props) {
  const queryClient = useQueryClient()
  const input = useRef<HTMLInputElement>(null)
  const queue = useRef<Promise<void>>(Promise.resolve())
  const [items, setItems] = useState<Item[]>([])
  const [month, setMonth] = useState('')
  const [dragging, setDragging] = useState(false)
  const busy = items.some((item) => item.status === 'waiting' || item.status === 'reading')
  const isPdf = kind === 'pdf'

  const patch = (id: number, changes: Partial<Item>) =>
    setItems((items) => items.map((item) => (item.id === id ? { ...item, ...changes } : item)))

  // A file dropped next to the box must not replace the page
  useEffect(() => {
    const prevent = (event: Event) => event.preventDefault()
    addEventListener('dragover', prevent)
    addEventListener('drop', prevent)
    return () => {
      removeEventListener('dragover', prevent)
      removeEventListener('drop', prevent)
    }
  }, [])

  // Nothing left to read or to decide: back to the table
  useEffect(() => {
    if (!items.length || !items.every(({ status }) => status === 'done' || status === 'skipped')) return
    const done = items.filter((item) => item.status === 'done')
    const [first] = done
    if (!first) return onClose()
    const name = [first.vat?.sellerName, first.vat?.invoiceNumber].filter(Boolean).join(', ')
    onDone({
      message:
        done.length > 1
          ? `${done.length} ${isPdf ? 'fatura eklendi' : 'dosya içe aktarıldı'}.`
          : (first.message ?? `Fatura eklendi${name && `: ${name}`}.`),
      incomplete: done.some((item) => item.vat && isIncomplete(item.vat)),
    })
  }, [items])

  async function read({ id, file, period }: Item, allowMissing = false) {
    patch(id, { status: 'reading' })
    try {
      const extension = isPdf ? /\.pdf$/i : /\.xls$/i
      if (!extension.test(file.name)) throw new ApiError(isPdf ? 'FILE_PDF' : 'FILE_XLS')
      if (file.size > MAX_SIZE) throw new ApiError('ERR023')
      if (isPdf) {
        const { vat } = await api.importPdf(file, period, allowMissing)
        patch(id, { status: 'done', vat })
      } else {
        const { createdCount, skippedCount } = await api.importExcel(file)
        const skipped = skippedCount ? ` Zaten kayıtlı ${skippedCount} fatura atlandı.` : ''
        patch(id, { status: 'done', message: `${createdCount} kayıt eklendi.${skipped}` })
      }
      queryClient.invalidateQueries()
    } catch (error) {
      const incomplete = error instanceof ApiError && error.code === 'ERR016'
      patch(id, { status: incomplete ? 'incomplete' : 'failed', error })
    }
  }

  // One file per request: Vercel limits the size of a request
  function enqueue(item: Item, allowMissing = false) {
    patch(item.id, { status: 'waiting' })
    queue.current = queue.current.then(() => read(item, allowMissing))
  }

  function add(files: FileList) {
    const period = month.replace('-', '') || undefined
    const added = [...files].map<Item>((file) => ({ id: nextId++, file, period, status: 'waiting' }))
    // Earlier failures are answered by the new choice
    setItems((items) => [...items.filter((item) => item.status !== 'failed'), ...added])
    for (const item of added) enqueue(item)
  }

  function drop(event: DragEvent) {
    event.preventDefault()
    setDragging(false)
    if (event.dataTransfer.files.length) add(event.dataTransfer.files)
  }

  return (
    <Modal
      title={isPdf ? 'Faturadan yükle' : 'Excel’den içe aktar'}
      onClose={() => {
        if (!busy) onClose()
      }}
    >
      <div className="upload">
        <div
          className={dragging ? 'dropzone dragging' : 'dropzone'}
          onDragOver={(event) => {
            event.preventDefault()
            setDragging(true)
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={drop}
        >
          <FileIcon size={30} />
          <strong>
            {isPdf ? 'Faturayı sürükleyip buraya bırakın' : 'KDV listesini sürükleyip buraya bırakın'}
          </strong>
          <button type="button" className="button primary" onClick={() => input.current?.click()}>
            Dosya seç
          </button>
          <p className="muted">
            {isPdf
              ? 'PDF biçiminde e-Fatura veya e-Arşiv, en fazla 4 MB'
              : '.xls biçiminde İndirilecek KDV Listesi, en fazla 4 MB'}
          </p>
          <input
            ref={input}
            type="file"
            aria-label="Dosya seç"
            accept={isPdf ? '.pdf,application/pdf' : '.xls'}
            multiple={isPdf}
            hidden
            onChange={(event) => {
              if (event.target.files?.length) add(event.target.files)
              event.target.value = ''
            }}
          />
        </div>

        {isPdf && (
          <label className="field">
            <span>KDV dönemi (isteğe bağlı)</span>
            <input type="month" value={month} onChange={(event) => setMonth(event.target.value)} />
            <small>Boş bırakırsanız fatura tarihinin ayı kullanılır.</small>
          </label>
        )}

        <ul className="imports" aria-live="polite">
          {items.map((item) => (
            <li key={item.id} className={item.status}>
              <ItemState
                item={item}
                onAccept={() => enqueue(item, true)}
                onSkip={() => patch(item.id, { status: 'skipped' })}
              />
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  )
}

function ItemState(props: { item: Item; onAccept: () => void; onSkip: () => void }) {
  const { item, onAccept, onSkip } = props
  const { status, error, vat, file } = item
  if (status === 'incomplete' && error instanceof ApiError) {
    return (
      <div role="alert">
        <strong>{error.fields.length ? 'Faturada eksik veri var' : 'Faturayı kontrol edin'}</strong>
        <p className="file-name">{file.name}</p>
        {error.fields.length > 0 && (
          <>
            <p>Şu veriler eksik veya okunamadı:</p>
            <ul className="missing-list">
              {error.fields.map((field) => (
                <li key={field}>{FIELDS[field] ?? field}</li>
              ))}
            </ul>
          </>
        )}
        {error.warnings.map((warning) => (
          <p key={warning}>{WARNINGS[warning]}</p>
        ))}
        <p>Yine de eklerseniz satır bu haliyle kaydedilir, sonra düzenleyebilirsiniz.</p>
        <div className="item-actions">
          <button type="button" className="button" onClick={onSkip}>
            Vazgeç
          </button>
          <button type="button" className="button primary" onClick={onAccept}>
            Yine de ekle
          </button>
        </div>
      </div>
    )
  }
  if (status === 'failed') {
    return (
      <div role="alert">
        <strong>{isFormatError(error) ? 'Format yanlış' : 'Dosya eklenemedi'}</strong>
        <p className="file-name">{file.name}</p>
        <p>{getErrorText(error)}</p>
      </div>
    )
  }
  return (
    <div>
      <strong className="file-name">{file.name}</strong>
      {status === 'waiting' && <p>Sırada</p>}
      {status === 'reading' && <p>Okunuyor…</p>}
      {status === 'skipped' && <p>Eklenmedi</p>}
      {status === 'done' && (
        <p>
          {vat
            ? [
                'Eklendi',
                vat.sellerName,
                formatDate(vat.invoiceDate),
                vat.netAmount && `${formatMoney(vat.netAmount)} TL`,
                vat.period && formatPeriod(vat.period),
              ]
                .filter(Boolean)
                .join(', ')
            : item.message}
        </p>
      )}
    </div>
  )
}
