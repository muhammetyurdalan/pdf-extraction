import { useState } from 'react'
import './how-it-works.css'

const STEPS = [
  { title: 'PDF faturayı yükleyin', text: 'Satıcı, tarih, fatura no ve KDV tutarları otomatik okunur.' },
  { title: 'Veritabanına kaydedilsin', text: 'Fatura KDV listenize eklenir. Eksik bilgi varsa size sorulur.' },
  { title: 'Excel olarak indirin', text: 'Liste, İndirilecek KDV Listesi biçiminde .xls dosyası olur.' },
]

const DISCS = [230, 208, 186]
const ROWS = [352, 370, 388]

/**
 * A looping picture of the work: an invoice is read, stored and written to Excel. Without the
 * animation (reduced motion) the styles show the finished state.
 */
export function HowItWorks() {
  const [paused, setPaused] = useState(false)
  return (
    <div className="how" data-paused={paused || undefined}>
      <svg viewBox="0 0 150 440" aria-hidden="true">
        <path className="how-line" d="M75 126v46M75 270v46" />
        {/* The packets wait hidden behind the drawings */}
        <g className="how-packet first">
          <rect x="52" y="98" width="46" height="18" rx="5" />
          <path d="M59 107h18M83 107h8" />
        </g>
        <g className="how-packet second">
          <rect x="52" y="238" width="46" height="18" rx="5" />
          <path d="M59 247h18M83 247h8" />
        </g>

        <path className="how-paper" d="M42 20h50l23 23v76a7 7 0 0 1-7 7H42a7 7 0 0 1-7-7V27a7 7 0 0 1 7-7Z" />
        <path className="how-fold" d="M92 20l23 23H98a6 6 0 0 1-6-6Z" />
        <rect x="43" y="30" width="30" height="15" rx="4" fill="#d8392f" />
        <text x="58" y="41">PDF</text>
        <path className="how-text" d="M45 58h52M45 69h40M45 80h48" />
        <path className="how-text found" d="M45 58h52M45 69h40M45 80h48" />
        <path className="how-text" d="M45 98h20M45 111h20M80 98h25M80 111h25" />
        <path className="how-text found" d="M80 98h25M80 111h25" />
        <rect className="how-scan" x="29" y="50" width="92" height="4" rx="2" />

        {DISCS.map((y, index) => (
          <g key={y}>
            <path className="how-disc" d={`M29 ${y}v18a46 13 0 0 0 92 0v-18Z`} />
            <path
              className="how-disc full"
              style={{ animationDelay: `${index * 0.35}s` }}
              d={`M29 ${y}v18a46 13 0 0 0 92 0v-18Z`}
            />
            <ellipse className="how-disc-top" cx="75" cy={y} rx="46" ry="13" />
          </g>
        ))}

        <rect className="how-paper" x="21" y="316" width="108" height="92" rx="7" />
        <path fill="#1c7c45" d="M28 316h94a7 7 0 0 1 7 7v15H21v-15a7 7 0 0 1 7-7Z" />
        <text x="41" y="331">XLS</text>
        <path className="how-grid" d="M21 361h108M21 379h108M69 338v70M99 338v70" />
        {ROWS.map((y, index) => (
          <path
            key={y}
            className="how-cells"
            style={{ animationDelay: `${index * 0.35}s` }}
            d={`M28 ${y - 2}h34M76 ${y - 2}h16M106 ${y - 2}h16`}
          />
        ))}
        <g className="how-done">
          <circle cx="127" cy="406" r="13" />
          <path d="m121 406 4.5 4.5 8-9" />
        </g>
      </svg>
      <ol>
        {STEPS.map(({ title, text }) => (
          <li key={title}>
            <strong>{title}</strong>
            <span>{text}</span>
          </li>
        ))}
      </ol>
      <button
        type="button"
        aria-label={paused ? 'Animasyonu oynat' : 'Animasyonu durdur'}
        title={paused ? 'Oynat' : 'Durdur'}
        onClick={() => setPaused(!paused)}
      >
        <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true">
          <path d={paused ? 'M8 5v14l11-7Z' : 'M7 5h3.5v14H7ZM13.5 5H17v14h-3.5Z'} />
        </svg>
      </button>
    </div>
  )
}
