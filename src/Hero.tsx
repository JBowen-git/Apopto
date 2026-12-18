import { WorldMap } from './WorldMap'
import { cieExample, relayFrames } from './cieExample'
import { HeroKeywords } from './HeroKeywords'
import { CieBreakdown } from './CieBreakdown'

export function Hero() {
  return (
    <main>
      <section className="hero" aria-labelledby="hero-title">
        <WorldMap />
        <div className="hero-content">
          <div className="hero-copy">
            <h1 id="hero-title" className="hero-title" aria-label="Mondium is encoding World Events to power clearer decisions">
              <span>Mondium is encoding</span>
              <HeroKeywords />
              <span>to power <span className="hero-title-underline">clearer decisions</span></span>
            </h1>
            <div className="hero-divider" aria-hidden="true" />
            <p className="hero-description">
              <strong>Encoded OSINT</strong> Every public act, by every government, written in one language within minutes. For people and AI that need to search it, count it and trace it.
            </p>
            <div className="hero-divider" aria-hidden="true" />
            <div className="hero-actions">
              <button type="button" disabled title="Coming soon" className="hero-apply">
                <span>Apply for the feed</span>
              </button>
              <button type="button" disabled title="Coming soon" className="hero-secondary">Learn more</button>
            </div>
          </div>
        </div>
        <aside className="hero-example" aria-label="Open-source intelligence and CIE example">
          <div className="hero-example-label">Open source <span aria-hidden="true">→</span> CIE</div>
          <p>{cieExample.summary}</p>
          <div className="hero-record-label">CIE encoding of the original</div>
          <CieBreakdown />
          <div className="hero-conclusion" aria-hidden="true">
            <p>The facts shouldn’t get lost in the retelling.</p>
            <span>Keep every event connected to its source.</span>
          </div>
          <p className="sr-only">The facts shouldn’t get lost in the retelling. Keep every event connected to its source.</p>
          <ul className="sr-only" aria-label="Illustrative headline sequence">
            {relayFrames.map((frame) => <li key={frame.label}>{frame.label}: {frame.text}</li>)}
          </ul>
        </aside>
      </section>
    </main>
  )
}
