import { useMutation } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { api, type ColorScheme, type Look, type User } from '../api'
import { getErrorText } from '../text'
import { applyLook, DEFAULT_LOOK, PRESETS, readableOn } from '../theme'
import { Modal } from './Dialog'
import { CheckIcon } from './icons'

const SCHEMES: Record<ColorScheme, string> = { LIGHT: 'Açık', DARK: 'Koyu', AUTO: 'Sistem' }

/** Shows a change at once and saves it to the account a moment later. */
export function useLook({ colorScheme, primaryColor, surfaceColor }: User) {
  // Once changed here, older answers of the server must not bring the old look back
  const [changed, setChanged] = useState<Look | null>(null)
  const look = changed ?? { colorScheme, primaryColor, surfaceColor }
  const save = useMutation({ mutationFn: (next: Look) => api.updateProfile(next) })
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)

  useLayoutEffect(
    () => applyLook(look),
    [look.colorScheme, look.primaryColor, look.surfaceColor],
  )
  useEffect(() => () => clearTimeout(timer.current), [])

  function change(changes: Partial<Look>) {
    const next = { ...look, ...changes }
    setChanged(next)
    // Dragging in a colour picker makes many changes; the account gets the last one
    clearTimeout(timer.current)
    timer.current = setTimeout(() => save.mutate(next), 600)
  }
  return { look, change, saving: save.isPending, error: save.error }
}

export function ThemeDrawer(props: ReturnType<typeof useLook> & { onClose: () => void }) {
  const { look, change, saving, error, onClose } = props

  const color = (key: 'primaryColor' | 'surfaceColor', label: string, hint: string) => (
    <label className="color-field">
      <input
        type="color"
        value={look[key].toLowerCase()}
        onChange={(event) => change({ [key]: event.target.value.toUpperCase() })}
      />
      <span>
        {label}
        <small>{hint}</small>
      </span>
      <code>{look[key]}</code>
    </label>
  )

  return (
    <Modal title="Görünüm" className="drawer" onClose={onClose}>
      <div className="drawer-body">
        <fieldset>
          <legend>Tema modu</legend>
          <div className="segments">
            {(Object.keys(SCHEMES) as ColorScheme[]).map((scheme) => (
              <button
                key={scheme}
                type="button"
                aria-pressed={look.colorScheme === scheme}
                onClick={() => change({ colorScheme: scheme })}
              >
                {SCHEMES[scheme]}
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend>Hazır temalar</legend>
          <div className="theme-presets">
            {PRESETS.map(({ name, primaryColor, surfaceColor }) => {
              const selected =
                look.primaryColor === primaryColor && look.surfaceColor === surfaceColor
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={selected}
                  style={selected ? { borderColor: primaryColor } : undefined}
                  onClick={() => change({ primaryColor, surfaceColor })}
                >
                  {/* A tiny top bar with a button */}
                  <span className="theme-sample" style={{ background: surfaceColor }}>
                    <i style={{ background: readableOn(surfaceColor) }} />
                    <b style={{ background: primaryColor, color: readableOn(primaryColor) }}>
                      {selected && <CheckIcon size={12} />}
                    </b>
                  </span>
                  {name}
                </button>
              )
            })}
          </div>
        </fieldset>
        <fieldset>
          <legend>Özel renkler</legend>
          {color('primaryColor', 'Ana renk', 'Düğmeler, bağlantılar ve seçili menü')}
          {color('surfaceColor', 'Yüzey rengi', 'Üst menü ve telefondaki alt menü')}
        </fieldset>
        {error && (
          <p className="error" role="alert">
            {getErrorText(error)}
          </p>
        )}
        <div className="drawer-foot">
          <span className="muted">
            {saving ? 'Kaydediliyor…' : 'Seçim hesabınıza kaydedilir.'}
          </span>
          <button type="button" className="text-button" onClick={() => change(DEFAULT_LOOK)}>
            Varsayılana dön
          </button>
        </div>
      </div>
    </Modal>
  )
}
