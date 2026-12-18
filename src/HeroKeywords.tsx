import { useEffect, useRef } from 'react'
import { cieExample } from './cieExample'
import { cyberGlyphs } from './cyberGlyphs'

const words = 'World Events'
const decryptGlyphs = `${cyberGlyphs}...`
const transitionSteps = 14
const stepDuration = 65

export function HeroKeywords() {
  const textRef = useRef<HTMLSpanElement>(null)
  const decryptRef = useRef<HTMLSpanElement>(null)

  useEffect(() => {
    const text = textRef.current
    const decrypt = decryptRef.current
    const hero = text?.closest('.hero')
    if (!text || !decrypt || !hero) return

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)')
    const measureContext = document.createElement('canvas').getContext('2d')
    let visible = false
    let timer: number | undefined
    let deadline = 0
    let remaining = 900
    let target = words
    let step = 0
    let transitioning = false

    const renderLetters = (length: number, letter: (index: number) => string) => {
      while (text.children.length < length) {
        const span = document.createElement('span')
        span.className = 'hero-title-letter'
        const measure = document.createElement('span')
        measure.className = 'hero-letter-measure'
        const display = document.createElement('span')
        display.className = 'hero-letter-display'
        span.append(measure, display)
        text.appendChild(span)
      }
      while (text.children.length > length) text.lastElementChild?.remove()
      Array.from(text.children).forEach((element, index) => {
        const span = element as HTMLSpanElement
        const measure = span.firstElementChild
        const display = span.lastElementChild
        if (measure) measure.textContent = target[index]
        if (display instanceof HTMLElement) {
          display.textContent = letter(index)
        }
      })
    }

    const renderDecrypting = (progressAt: (index: number) => number) => {
      const fontSize = Number.parseFloat(getComputedStyle(text).fontSize)
      if (!measureContext || !fontSize) return
      measureContext.font = `${fontSize * 0.53}px monospace`
      const count = Math.max(1, Math.floor(decrypt.clientWidth / (measureContext.measureText('0').width + fontSize * 0.04)))
      decrypt.style.gridTemplateColumns = `repeat(${count}, minmax(0, 1fr))`
      while (decrypt.children.length < count) decrypt.appendChild(document.createElement('span'))
      while (decrypt.children.length > count) decrypt.lastElementChild?.remove()

      const bounds = decrypt.getBoundingClientRect()
      const letters = Array.from(text.children, (element) => element.getBoundingClientRect())
      Array.from(decrypt.children).forEach((element, index) => {
        const center = bounds.left + (index + 0.5) * bounds.width / count
        const letterIndex = letters.reduce((nearest, rect, i) => {
          const distance = Math.abs(center - (rect.left + rect.right) / 2)
          const current = letters[nearest]
          return distance < Math.abs(center - (current.left + current.right) / 2) ? i : nearest
        }, 0)
        const resolved = progressAt(letterIndex) >= 0.95
        element.textContent = resolved ? '' : decryptGlyphs[(step * 13 + index * 17) % decryptGlyphs.length]
      })
    }

    const schedule = (delay: number) => {
      remaining = delay
      deadline = performance.now() + delay
      timer = window.setTimeout(advance, delay)
    }

    const advance = () => {
      timer = undefined
      if (!transitioning) {
        transitioning = true
        step = 0
        text.dataset.cie = String(target !== words)
        decrypt.style.display = target === words ? 'grid' : 'none'
      }

      step++
      if (step >= transitionSteps) {
        renderLetters(target.length, (index) => target[index])
        decrypt.style.display = 'none'
        transitioning = false
        const showingWords = target === words
        target = showingWords ? cieExample.expression : words
        schedule(showingWords ? 6500 : 4000)
        return
      }

      const progressAt = (index: number) => Math.max(0, Math.min(1, step / transitionSteps * 1.5 - index / target.length * 0.5))
      renderLetters(target.length, (index) => {
        const character = target[index]
        const progress = progressAt(index)
        if (target === words) return progress >= 0.95 ? character : ''
        if (character && (progress >= 0.95 || (character === ' ' && target !== words))) return character
        return cyberGlyphs[(step * 13 + index * 17) % cyberGlyphs.length]
      })
      if (target === words) renderDecrypting(progressAt)
      schedule(stepDuration)
    }

    const sync = () => {
      const active = visible && !document.hidden && !reducedMotion.matches
      if (active && timer === undefined) schedule(remaining)
      else if (!active && timer !== undefined) {
        window.clearTimeout(timer)
        timer = undefined
        remaining = Math.max(0, deadline - performance.now())
      }
    }

    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      sync()
    })
    observer.observe(hero)
    document.addEventListener('visibilitychange', sync)
    reducedMotion.addEventListener('change', sync)

    return () => {
      observer.disconnect()
      if (timer !== undefined) window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', sync)
      reducedMotion.removeEventListener('change', sync)
    }
  }, [])

  return (
    <span className="hero-title-keywords" aria-hidden="true">
      <span className="hero-title-placeholder">{words}</span>
      <span ref={decryptRef} className="hero-title-decrypting" />
      <span ref={textRef} className="hero-title-animated" data-cie="true">
        {Array.from(cieExample.expression, (character, index) => (
          <span key={index} className="hero-title-letter">
            <span className="hero-letter-measure">{character}</span>
            <span className="hero-letter-display">{character}</span>
          </span>
        ))}
      </span>
      <span className="hero-title-reduced">{words}</span>
    </span>
  )
}
