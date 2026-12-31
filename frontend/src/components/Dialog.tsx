import { type FormEvent, type ReactNode, useEffect, useId, useRef } from 'react'
import { getErrorText } from '../text'
import { CloseIcon } from './icons'

interface Props {
  title: string
  submitLabel: string
  pending: boolean
  error: unknown
  wide?: boolean
  danger?: boolean
  onSubmit: () => void
  onClose: () => void
  children: ReactNode
}

export function Modal(props: {
  title: string
  className?: string
  onClose: () => void
  children: ReactNode
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current!
    dialog.showModal()
    return () => dialog.close()
  }, [])

  return (
    <dialog
      ref={ref}
      className={props.className}
      aria-labelledby={titleId}
      onCancel={(event) => {
        // A file picker inside the dialog also sends a cancel event
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        props.onClose()
      }}
    >
      <div className="dialog-head">
        <h2 id={titleId}>{props.title}</h2>
        <button type="button" className="icon-button" aria-label="Kapat" onClick={props.onClose}>
          <CloseIcon />
        </button>
      </div>
      {props.children}
    </dialog>
  )
}

export function FormDialog(props: Props) {
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!props.pending) props.onSubmit()
  }

  return (
    <Modal title={props.title} className={props.wide ? 'wide' : undefined} onClose={props.onClose}>
      <form onSubmit={submit}>
        <div className="dialog-body">{props.children}</div>
        {props.error != null && (
          <p className="error" role="alert">
            {getErrorText(props.error)}
          </p>
        )}
        <div className="dialog-actions">
          <button type="button" className="button" onClick={props.onClose}>
            Vazgeç
          </button>
          <button
            className={`button ${props.danger ? 'danger' : 'primary'}`}
            disabled={props.pending}
          >
            {props.submitLabel}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export function Field(props: { label: string; hint?: string; span?: boolean; children: ReactNode }) {
  return (
    <label className={props.span ? 'field span' : 'field'}>
      <span>{props.label}</span>
      {props.children}
      {props.hint && <small>{props.hint}</small>}
    </label>
  )
}
