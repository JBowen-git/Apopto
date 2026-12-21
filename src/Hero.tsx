import { WorldMap } from './WorldMap'
import { HeroKeywords } from './HeroKeywords'

export function Hero() {
  return (
    <main className="home-main">
      <section className="hero" aria-labelledby="hero-title">
        <WorldMap />
        <div className="hero-content">
          <div className="hero-copy">
            <h1 id="hero-title" className="hero-title" aria-label="Mondium is encoding World Events to power clearer decisions">
              <span><strong className="hero-title-brand">Mondium</strong> is encoding</span>
              <HeroKeywords />
              <span>to power <span className="hero-title-underline">clearer decisions</span></span>
            </h1>
            <div className="hero-divider" aria-hidden="true" />
            <p className="hero-description">
              <strong>Encoded OSINT</strong> Every public act, by every government, written in one language within minutes. For people and AI that need to search it, count it and trace it. Intelligence built for the 21st century.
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
        <aside className="hero-insight" aria-labelledby="hero-insight-title">
          <p className="hero-insight-label">Computed Intelligence</p>
          <h2 id="hero-insight-title">Intelligence built for modern systems</h2>
          <p className="hero-insight-copy">For investment, risk, and strategy teams, Mondium turns public information into structured, source-linked intelligence that people and systems can search and compare.</p>
        </aside>
      </section>
      <section className="hero-continuation" aria-label="More from Mondium" />
    </main>
  )
}
