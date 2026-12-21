import { memo, useEffect, useRef } from 'react'
import { worldLand } from './worldLand'
import { cieExample } from './cieExample'
import { getCieMapGlyph } from './mapGlyphs.mjs'
import { mapCieExamples } from './mapCieExamples.mjs'
import { createMapRain, getCellRainStrength, getFallingLetterY } from './mapRain.mjs'

const mapCieStream = [cieExample.expression, ...mapCieExamples].join(' ')
const mapGlyphs = 'abcdefghijklmnopqrstuvwxyz0123456789'
const mapCells = worldLand.flatMap((row, y) => Array.from(row, (cell, x) => {
  if (cell !== '1') return null
  const index = ((x * 71 + y * 113 + x * y * 3) ^ (x * 19 + y * 47)) % mapGlyphs.length
  const distance = Math.hypot(((x + 0.5) / 200 - 0.5) / 0.68, ((y + 0.5) / 52 - 0.5) / 0.65)
  const fade = Math.max(0, Math.min(1, (0.82 - distance) / (0.82 - 0.16)))
  return { x, y, character: mapGlyphs[index], opacity: Math.round(fade * 0.22 * 1000) / 1000 }
}).filter((cell) => cell !== null))
const { arrivals, fullTime } = createMapRain(mapCells)

export const WorldMap = memo(function WorldMap() {
  const mapRef = useRef<SVGSVGElement>(null)

  useEffect(() => {
    const map = mapRef.current
    const hero = map?.closest<HTMLElement>('.hero')
    if (!map || !hero) return

    const letters = new Map<string, { element: SVGTextElement; original: string }>()
    map.querySelectorAll<SVGTextElement>('.hero-map-letter').forEach((element) => {
      const key = element.dataset.cell
      if (key) letters.set(key, { element, original: element.textContent ?? '' })
    })
    const activeLetters = new Map<string, string>()
    let sectionBoundary = Infinity
    let currentTime = 0
    const restoreLetter = (key: string) => {
      const letter = letters.get(key)
      if (!letter) return
      letter.element.textContent = letter.original
      letter.element.style.removeProperty('fill')
      letter.element.style.removeProperty('fill-opacity')
    }

    const draw = (elapsed: number) => {
      const time = Math.min(elapsed, fullTime)
      currentTime = time
      const fallingPositions = Array.from({ length: 200 }, (_, x) => getFallingLetterY(time, x))
      const extraPositions = Array.from({ length: 200 }, (_, x) => x % 2 === 0 ? getFallingLetterY(time, x, 1) : null)
      const nextKeys = new Set<string>()
      for (const { cell, startsAt } of arrivals) {
        const strength = Math.max(
          getCellRainStrength(cell.y, time, startsAt, fallingPositions[cell.x]),
          getCellRainStrength(cell.y, time, startsAt, extraPositions[cell.x]),
        )
        if (strength <= 0) continue
        const key = `${cell.x},${cell.y}`
        const letter = letters.get(key)
        if (!letter) continue
        nextKeys.add(key)
        const cieCharacter = getCieMapGlyph(mapCieStream, cell.x, cell.y)
        const character = time < startsAt && cieCharacter === ' ' ? cell.character : cieCharacter
        const letterOpacity = cell.opacity * (1 + strength)
        const inContinuation = cell.y * 10 + 9 >= sectionBoundary
        const signature = `${character}:${letterOpacity.toFixed(3)}:${strength.toFixed(2)}:${inContinuation}`
        if (activeLetters.get(key) === signature) continue
        letter.element.textContent = character
        letter.element.style.fill = inContinuation ? '#fff' : `rgb(255, ${Math.round(255 - 133 * strength)}, ${Math.round(255 - 224 * strength)})`
        letter.element.style.fillOpacity = String(letterOpacity)
        activeLetters.set(key, signature)
      }
      for (const key of activeLetters.keys()) {
        if (!nextKeys.has(key)) {
          restoreLetter(key)
          activeLetters.delete(key)
        }
      }
    }

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let animationFrame = 0
    let startTime: number | undefined
    let elapsedBeforePause = 0
    let lastDrawTime = -Infinity
    let isAnimating = false
    let heroVisible = false
    let finished = false

    const updateSectionBoundary = () => {
      const mapBounds = map.getBoundingClientRect()
      if (!mapBounds.height) return
      sectionBoundary = (hero.getBoundingClientRect().bottom - mapBounds.top) / mapBounds.height * 520
      draw(currentTime)
    }
    const resizeObserver = new ResizeObserver(updateSectionBoundary)
    resizeObserver.observe(map)
    resizeObserver.observe(hero)
    updateSectionBoundary()

    const frame = (now: number) => {
      startTime ??= now
      const elapsed = elapsedBeforePause + now - startTime
      if (now - lastDrawTime >= 60 || elapsed >= fullTime) {
        draw(elapsed)
        lastDrawTime = now
      }
      if (elapsed >= fullTime) {
        finished = true
        isAnimating = false
        return
      }
      animationFrame = window.requestAnimationFrame(frame)
    }

    const syncAnimation = () => {
      const shouldAnimate = heroVisible && !document.hidden && !motionPreference.matches && !finished
      if (!shouldAnimate && isAnimating) {
        window.cancelAnimationFrame(animationFrame)
        if (startTime !== undefined) elapsedBeforePause += performance.now() - startTime
        startTime = undefined
        isAnimating = false
      }
      if (motionPreference.matches && heroVisible) {
        draw(fullTime)
      } else if (shouldAnimate && !isAnimating) {
        lastDrawTime = -Infinity
        isAnimating = true
        animationFrame = window.requestAnimationFrame(frame)
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      heroVisible = entry.isIntersecting
      syncAnimation()
    })
    observer.observe(hero)
    motionPreference.addEventListener('change', syncAnimation)
    document.addEventListener('visibilitychange', syncAnimation)
    return () => {
      observer.disconnect()
      resizeObserver.disconnect()
      window.cancelAnimationFrame(animationFrame)
      for (const key of activeLetters.keys()) restoreLetter(key)
      motionPreference.removeEventListener('change', syncAnimation)
      document.removeEventListener('visibilitychange', syncAnimation)
    }
  }, [])

  return (
    <div className="hero-map" aria-hidden="true">
      <svg ref={mapRef} className="hero-map-image" viewBox="0 0 1200 520" focusable="false" xmlSpace="preserve">
        <g fill="#fff" fontFamily="ui-monospace, monospace" fontSize="10" fontWeight="400">
          {mapCells.map(({ x, y, character, opacity }) => (
            <text key={`${x},${y}`} className="hero-map-letter" data-cell={`${x},${y}`} x={x * 6} y={y * 10 + 9} fillOpacity={opacity}>{character}</text>
          ))}
        </g>
      </svg>
    </div>
  )
})
