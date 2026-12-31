import type { ReactNode } from 'react'
import { HowItWorks } from './HowItWorks'

/** Sign in and registration: what the app does on the left, the form on the right */
export function SplitLayout({ children }: { children: ReactNode }) {
  return (
    <main className="sign-in">
      <section className="sign-in-intro">
        <Brand />
        <h2>Faturayı yükleyin, KDV listeniz hazır olsun.</h2>
        <HowItWorks />
      </section>
      <div className="sign-in-side">
        <Brand />
        {children}
      </div>
    </main>
  )
}

function Brand() {
  return (
    <div className="sign-in-brand">
      <img src="/favicon.svg" alt="" width="44" height="44" />
      KDV Hesapla
    </div>
  )
}
