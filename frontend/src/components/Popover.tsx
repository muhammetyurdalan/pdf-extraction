import { type ReactNode, useEffect, useLayoutEffect, useRef, useState } from 'react'

interface Props {
  className?: string
  label: ReactNode
  ariaLabel?: string
  panelClassName?: string
  children: (close: () => void) => ReactNode
}

/** A button that opens a small panel below itself. Closes on Escape and on an outside click. */
export function Popover({ className, label, ariaLabel, panelClassName, children }: Props) {
  const [opened, setOpened] = useState(false)
  const root = useRef<HTMLSpanElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)

  function close() {
    setOpened(false)
    button.current?.focus()
  }

  // Fixed position: the panel is not cut by scrolling containers and stays in the window
  useLayoutEffect(() => {
    if (!opened) return
    const place = () => {
      const anchor = button.current!.getBoundingClientRect()
      const element = panel.current!
      const left = Math.min(anchor.left, window.innerWidth - element.offsetWidth - 8)
      element.style.left = `${Math.max(8, left)}px`
      element.style.top = `${anchor.bottom + 6}px`
      element.style.maxHeight = `${Math.max(160, window.innerHeight - anchor.bottom - 16)}px`
    }
    place()
    panel.current!.querySelector<HTMLElement>('input, button, a')?.focus()
    addEventListener('resize', place)
    addEventListener('scroll', place, true)
    return () => {
      removeEventListener('resize', place)
      removeEventListener('scroll', place, true)
    }
  }, [opened])

  useEffect(() => {
    if (!opened) return
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpened(false)
    }
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close()
    }
    addEventListener('pointerdown', onPointer)
    addEventListener('keydown', onKey)
    return () => {
      removeEventListener('pointerdown', onPointer)
      removeEventListener('keydown', onKey)
    }
  }, [opened])

  return (
    <span
      ref={root}
      className="popover"
      onBlur={(event) => {
        if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) {
          setOpened(false)
        }
      }}
    >
      <button
        ref={button}
        type="button"
        className={className}
        aria-label={ariaLabel}
        aria-expanded={opened}
        onClick={() => setOpened(!opened)}
      >
        {label}
      </button>
      {opened && (
        <div ref={panel} className={`popover-panel ${panelClassName ?? ''}`}>
          {children(close)}
        </div>
      )}
    </span>
  )
}
