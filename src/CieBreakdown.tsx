import { useEffect, useRef, useState } from 'react'

const elements = [
  { code: 'can', description: 'Canada — the country of the first actor.' },
  { code: 'hgp', description: 'Head of government — Canada’s prime minister.' },
  { code: '[sp]', description: 'Speaks — a conversation without a meeting.' },
  { code: 'ukr', description: 'Ukraine — the country of the second actor.' },
  { code: 'hsp', description: 'Head of state — Ukraine’s president.' },
] as const

export function CieBreakdown() {
  const [selected, setSelected] = useState(0)
  const [preview, setPreview] = useState<number | null>(null)
  const previewTimer = useRef<number | null>(null)
  const active = preview ?? selected

  const cancelPreviewReset = () => {
    if (previewTimer.current !== null) window.clearTimeout(previewTimer.current)
    previewTimer.current = null
  }

  useEffect(() => () => cancelPreviewReset(), [])

  const token = (index: number, dot = false) => (
    <button
      type="button"
      className="hero-cie-token"
      data-active={active === index}
      data-action={index === 2}
      aria-pressed={selected === index}
      aria-describedby="cie-element-description"
      onPointerEnter={(event) => {
        if (event.pointerType !== 'touch') {
          cancelPreviewReset()
          setPreview(index)
        }
      }}
      onFocus={() => { cancelPreviewReset(); setPreview(index) }}
      onBlur={() => setPreview(null)}
      onClick={() => setSelected(index)}
    >
      {dot && <span aria-hidden="true">.</span>}{elements[index].code}
    </button>
  )

  return (
    <>
      <code className="hero-cie-expression" aria-label="CIE expression" onPointerLeave={() => {
        cancelPreviewReset()
        previewTimer.current = window.setTimeout(() => { setPreview(null); previewTimer.current = null }, 450)
      }}>
        {token(0)}{token(1, true)}{token(2)}{token(3)}{token(4, true)}
      </code>
      <div id="cie-element-description" className="hero-cie-description" aria-live="polite" aria-atomic="true">
        {elements[active].description}
      </div>
    </>
  )
}
