import { useEffect, useRef, useState } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'

const navigation = [
  { label: 'How it works', hash: 'story' },
  { label: 'Try it', hash: 'try' },
  { label: 'The language', hash: 'design' },
  { label: 'AI you can check', hash: 'check' },
]

function NavigationItems({ onNavigate }: { onNavigate?: () => void }) {
  const currentHash = useRouterState({ select: (state) => state.location.hash })
  const navRef = useRef<HTMLElement>(null)
  const [hoveredHash, setHoveredHash] = useState<string | null>(null)
  const [focusedHash, setFocusedHash] = useState<string | null>(null)
  const [indicator, setIndicator] = useState({ left: 0, top: 0, width: 0, visible: false })
  const targetHash = hoveredHash ?? focusedHash ?? currentHash

  useEffect(() => {
    const nav = navRef.current
    if (!nav) return

    const updateIndicator = () => {
      const target = Array.from(nav.querySelectorAll<HTMLElement>('[data-nav-hash]'))
        .find((item) => item.dataset.navHash === targetHash)
      if (!target || !nav.getClientRects().length) {
        setIndicator((previous) => ({ ...previous, visible: false }))
        return
      }
      const navRect = nav.getBoundingClientRect()
      const targetRect = target.getBoundingClientRect()
      setIndicator({
        left: targetRect.left - navRect.left,
        top: targetRect.bottom - navRect.top - 4,
        width: targetRect.width,
        visible: true,
      })
    }

    updateIndicator()
    const observer = new ResizeObserver(updateIndicator)
    observer.observe(nav)
    nav.querySelectorAll('[data-nav-hash]').forEach((item) => observer.observe(item))
    window.addEventListener('resize', updateIndicator)
    return () => {
      observer.disconnect()
      window.removeEventListener('resize', updateIndicator)
    }
  }, [targetHash])

  return (
    <>
      <nav ref={navRef} aria-label="Main navigation" onMouseLeave={() => setHoveredHash(null)} className="relative flex flex-col items-start gap-2 min-[1200px]:flex-row min-[1200px]:items-center min-[1200px]:gap-10">
        {navigation.map(({ label, hash }) => (
          <Link
            key={hash}
            data-nav-hash={hash}
            onMouseEnter={() => setHoveredHash(hash)}
            onFocus={() => setFocusedHash(hash)}
            onBlur={() => setFocusedHash(null)}
            to="/"
            hash={hash}
            activeOptions={{ exact: true, includeHash: true }}
            onClick={onNavigate}
            aria-current={currentHash === hash ? 'location' : undefined}
            className="nav-tab relative inline-flex min-h-11 items-center whitespace-nowrap text-left text-[0.95rem] font-light no-underline"
          >
            {label}
          </Link>
        ))}
        <span
          aria-hidden="true"
          className="nav-indicator"
          style={{ left: indicator.left, top: indicator.top, width: indicator.width, opacity: indicator.visible ? 1 : 0 }}
        />
      </nav>
      <button type="button" disabled title="Coming soon" className="inline-flex min-h-12 cursor-pointer items-center gap-4 whitespace-nowrap rounded-full border border-[#0b2149]/70 bg-transparent px-5 py-1.5 text-[0.95rem] font-light transition-colors hover:border-[#0b2149] hover:bg-[#0b2149]/10 motion-reduce:transition-none min-[1200px]:mr-10">
        <span>Apply for the feed</span>
      </button>
    </>
  )
}

export function Navbar() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <header className="sticky top-0 z-10 flex h-[80px] items-center bg-[#f7f6f1] pl-6 font-[Inter,sans-serif] font-light tracking-[0.12em] text-[#0b2149] sm:pl-10">
      <Link to="/" aria-label="Mondium home" className="inline-flex shrink-0 items-center gap-3 text-[#0b2149] no-underline">
        <span aria-hidden="true" className="h-9 w-9 shrink-0 bg-current [mask:url(/reference/mondium-logo.svg)_center/contain_no-repeat]" />
        <span className="font-[Inter,sans-serif] text-[1.56rem] font-light tracking-[0.12em]">MONDIUM</span>
      </Link>
      <div className="ml-auto hidden h-full items-center gap-10 font-[Inter,sans-serif] min-[1200px]:flex">
        <NavigationItems />
      </div>
      <button
        type="button"
        aria-expanded={menuOpen}
        aria-controls={menuOpen ? 'mobile-navigation' : undefined}
        onClick={() => setMenuOpen(!menuOpen)}
        className="ml-auto mr-6 min-h-11 px-2 font-[Inter,sans-serif] text-sm font-light min-[1200px]:hidden"
      >
        {menuOpen ? 'Close' : 'Menu'}
      </button>
      {menuOpen && (
        <div id="mobile-navigation" className="absolute inset-x-0 top-full flex flex-col items-start gap-4 border-t border-[#0b2149]/20 bg-[#f7f6f1] p-6 font-[Inter,sans-serif] shadow-lg 2xl:hidden">
          <NavigationItems onNavigate={() => setMenuOpen(false)} />
        </div>
      )}
    </header>
  )
}
