import { memo, useEffect, useRef } from 'react'
import { worldLand } from './worldLand'
import { cieExample } from './cieExample'
import { cyberGlyphs } from './cyberGlyphs'
import { getRelayHeadline } from './relayHeadlines.mjs'
import { createCarrierRoute, createInfectionSchedule, createSpreadTimings, getConnectionOpacity, getElapsedForSpreadTime, getFlickerTick, getHeadlineOpacity, getPreservedSpreadTiming, getSpreadState, omitFinalFlight, type SpreadTiming } from './spreadLogic.mjs'

type Point = readonly [number, number]
type Bounds = { left: number; right: number; top: number; bottom: number }

// Approximate Ottawa and Kyiv cells from the reference map's geographic grid.
const storyAnchors: Point[] = [[64, 9], [114, 8]]

// Sample the land mask so endpoints and their surrounding characters sit on land.
const landPoints: Point[] = [...storyAnchors]
for (let y = 2; y < worldLand.length - 2; y += 3) {
  for (let x = 2; x < 198; x += 4) {
    if (worldLand[y][x] === '1') landPoints.push([x, y])
  }
}

const glyphs = cyberGlyphs
const mapGlyphs = 'abcdefghijklmnopqrstuvwxyz0123456789'
const mapCells = worldLand.flatMap((row, y) => Array.from(row, (cell, x) => {
  if (cell !== '1') return null
  const index = ((x * 71 + y * 113 + x * y * 3) ^ (x * 19 + y * 47)) % mapGlyphs.length
  const distance = Math.hypot(((x + 0.5) / 200 - 0.5) / 0.68, ((y + 0.5) / 52 - 0.5) / 0.65)
  const fade = Math.max(0, Math.min(1, (0.82 - distance) / (0.82 - 0.16)))
  return { x, y, character: mapGlyphs[index], opacity: Math.round(fade * 0.22 * 1000) / 1000 }
}).filter((cell) => cell !== null))
const mapCellByKey = new Map(mapCells.map((cell) => [`${cell.x},${cell.y}`, cell]))
// A third of the glyphs flicker; all glyphs still change color as the spread reaches them.
const animatedMapCells = new Set(mapCells.filter(({ x, y }) =>
  (((x * 71 + y * 113 + x * y * 3) ^ (x * 19 + y * 47)) >>> 2) % 3 === 0,
))
const nearbyOffsets: Point[] = [[0, -1], [-1, 0], [1, 0], [0, 1]]
const maxRoutePoints = 36
const flickerDuration = 1600
const lineDuration = 1100
const stepDuration = flickerDuration + lineDuration
const holdDuration = 5000
const fadeDuration = 1500
const spreadTravelTime = 120
const trailFadeDuration = 2700
const launchInterval = 4500
const maxLaunchInterval = 12000

type MapCell = (typeof mapCells)[number]
type LetterState = { character: string; opacity: number; bold: boolean; strength: number }
type SpreadPlan = {
  cycle: number
  route: Point[]
  timings: SpreadTiming[]
  trailTimings: SpreadTiming[]
  headlineCount: number
  infections: Array<{ cell: MapCell; startsAt: number }>
  fullTime: number
  settledTime: number
  postFlightSpeed: number
  cycleDuration: number
}

export const WorldMap = memo(function WorldMap() {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const newsLayerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    const context = canvas?.getContext('2d')
    const hero = canvas?.closest<HTMLElement>('.hero')
    const newsLayer = newsLayerRef.current
    const conclusion = hero?.querySelector<HTMLElement>('.hero-conclusion')
    if (!canvas || !context || !hero || !newsLayer) return
    const newsCards = Array.from(newsLayer.querySelectorAll<HTMLElement>('.hero-news-card'))
    const hideHeadlines = () => newsCards.forEach((card) => { card.style.opacity = '0' })

    const letters = new Map<string, { element: SVGTextElement; original: string }>()
    hero.querySelectorAll<SVGTextElement>('.hero-map-letter').forEach((element) => {
      const key = element.dataset.cell
      if (key) letters.set(key, { element, original: element.textContent ?? '' })
    })
    const activeLetters = new Map<string, string>()
    const restoreLetter = (key: string) => {
      const letter = letters.get(key)
      if (!letter) return
      letter.element.textContent = letter.original
      letter.element.style.removeProperty('fill')
      letter.element.style.removeProperty('fill-opacity')
      letter.element.style.removeProperty('font-weight')
    }
    const updateLetters = (next: Map<string, LetterState>) => {
      for (const key of activeLetters.keys()) {
        if (!next.has(key)) {
          restoreLetter(key)
          activeLetters.delete(key)
        }
      }
      for (const [key, state] of next) {
        const signature = `${state.character}:${state.opacity.toFixed(2)}:${state.bold}:${state.strength.toFixed(2)}`
        if (activeLetters.get(key) === signature) continue
        const letter = letters.get(key)
        if (!letter) continue
        letter.element.textContent = state.character
        letter.element.style.fill = `rgb(255, ${Math.round(255 - 133 * state.strength)}, ${Math.round(255 - 224 * state.strength)})`
        letter.element.style.fillOpacity = String(state.opacity)
        letter.element.style.fontWeight = state.bold ? '800' : '400'
        activeLetters.set(key, signature)
      }
    }

    const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
    let width = 0
    let height = 0
    let animationFrame = 0
    let startTime: number | undefined
    let elapsedBeforePause = 0
    let lastDrawTime = -Infinity
    let isAnimating = false
    let heroVisible = false
    let currentCycle = 0
    let plan: SpreadPlan | undefined
    let lastGlyphFrame = -1
    let visiblePoints: Point[] = []
    let visibleBounds: Bounds = { left: 0, right: 0, top: 0, bottom: 0 }
    let protectedBounds: Bounds[] = []
    let newsScale = 1

    const point = ([x, y]: Point) => ({ x: (x + 0.5) / 200 * width, y: (y + 0.5) / 52 * height })

    const updateVisiblePoints = () => {
      const mapRect = canvas.getBoundingClientRect()
      const heroRect = hero.getBoundingClientRect()
      const inset = 24
      newsScale = Math.max(1, Math.min(window.innerWidth / 1920, 1.6))
      newsLayer.style.setProperty('--news-scale', String(newsScale))
      const cardOffset = 108 * newsScale
      visibleBounds = {
        left: Math.max(0, heroRect.left, mapRect.left) - mapRect.left + inset,
        right: Math.min(window.innerWidth, heroRect.right, mapRect.right) - mapRect.left - inset,
        top: Math.max(80, heroRect.top, mapRect.top) - mapRect.top + inset,
        bottom: Math.min(window.innerHeight, heroRect.bottom, mapRect.bottom) - mapRect.top - inset,
      }
      const textRects = Array.from(hero.querySelectorAll<HTMLElement>('.hero-title, .hero-description, .hero-actions, .hero-example'))
        .map((element) => element.getBoundingClientRect())
      protectedBounds = textRects.map((rect) => ({
        left: rect.left - mapRect.left,
        right: rect.right - mapRect.left,
        top: rect.top - mapRect.top,
        bottom: rect.bottom - mapRect.top,
      }))
      const onScreen = landPoints.filter((candidate) => {
        const { x, y } = point(candidate)
        const isAnchor = storyAnchors.includes(candidate)
        return x >= visibleBounds.left && x <= visibleBounds.right && y >= visibleBounds.top + (isAnchor ? 0 : cardOffset) && y <= visibleBounds.bottom
      })
      const clearOfText = onScreen.filter((candidate) => {
        const { x, y } = point(candidate)
        const screenX = x + mapRect.left
        const screenY = y + mapRect.top
        const cardWidth = Math.min(230 * newsScale, visibleBounds.right - visibleBounds.left)
        const cardLeft = Math.max(visibleBounds.left, Math.min(x - cardWidth / 2, visibleBounds.right - cardWidth)) + mapRect.left
        const cardTop = screenY - cardOffset
        return !textRects.some((rect) =>
          (screenX >= rect.left - inset && screenX <= rect.right + inset && screenY >= rect.top - inset && screenY <= rect.bottom + inset)
          || (cardLeft < rect.right + inset && cardLeft + cardWidth > rect.left - inset && cardTop < rect.bottom + inset && screenY > rect.top - inset),
        )
      })
      // If a very small viewport leaves little space outside the text, keep
      // endpoints visible and use the available land rather than placing them off-screen.
      const anchors = storyAnchors.filter((anchor) => onScreen.includes(anchor))
      const otherPoints = (clearOfText.length >= 2 ? clearOfText : onScreen).filter((candidate) => !storyAnchors.includes(candidate))
      // Never substitute an unrelated location for either end of the original story.
      const nextPoints = anchors.length === storyAnchors.length ? [...anchors, ...otherPoints] : []
      if (nextPoints.length !== visiblePoints.length || nextPoints.some((candidate, i) => candidate !== visiblePoints[i])) {
        visiblePoints = nextPoints
        plan = undefined
        startTime = undefined
        elapsedBeforePause = 0
        lastGlyphFrame = -1
      }
    }

    const buildPlan = (cycle: number): SpreadPlan => {
      const pointCount = Math.min(maxRoutePoints, visiblePoints.length)
      const plannedTimings = createSpreadTimings(pointCount, stepDuration, launchInterval)
      const visibleWidth = Math.max(0, visibleBounds.right - visibleBounds.left)
      const visibleHeight = Math.max(0, visibleBounds.bottom - visibleBounds.top)
      const minimumDistance = Math.min(480, Math.max(160, Math.hypot(visibleWidth, visibleHeight) * 0.45))
      const original = createCarrierRoute(
        visiblePoints, plannedTimings, cycle, minimumDistance, width, height, spreadTravelTime,
        { cells: mapCells, baseInterval: launchInterval, maxInterval: maxLaunchInterval, stepDuration, preferredRoute: storyAnchors },
      )
      const { route, infectionTimings, timings } = omitFinalFlight(original)
      // Keep the original timeline, leaving space where the removed flight was.
      const settledTime = Math.max(...original.timings.map((timing) => timing.ready))
      // A carrier seeds its destination only when its connection arrives.
      const { infections, fullTime: remainingFullTime } = createInfectionSchedule(mapCells, route, infectionTimings, spreadTravelTime, flickerDuration, settledTime)
      const { fullTime: originalFullTime } = createInfectionSchedule(mapCells, original.route, original.infectionTimings, spreadTravelTime, flickerDuration, settledTime)
      const { fullTime, speed: postFlightSpeed } = getPreservedSpreadTiming(originalFullTime, remainingFullTime, settledTime)
      const completionTime = getElapsedForSpreadTime(fullTime, settledTime, postFlightSpeed)
      return { cycle, route, timings, trailTimings: original.timings, headlineCount: original.route.length, infections, fullTime, settledTime, postFlightSpeed, cycleDuration: completionTime + holdDuration + fadeDuration }
    }

    const draw = (elapsed: number, staticView = false) => {
      if (!width || !height) return
      context.clearRect(0, 0, width, height)
      if (visiblePoints.length < 2) {
        if (conclusion) conclusion.style.opacity = '0'
        hideHeadlines()
        updateLetters(new Map())
        return
      }
      plan ??= buildPlan(currentCycle)
      const { cycle, route, timings, trailTimings, headlineCount, infections, fullTime, settledTime, postFlightSpeed } = plan
      const completionTime = getElapsedForSpreadTime(fullTime, settledTime, postFlightSpeed)
      const state = getSpreadState(elapsed, fullTime, holdDuration, fadeDuration, settledTime, postFlightSpeed)
      const time = state.simulationTime
      const animationTime = Math.min(elapsed, completionTime)
      const opacity = staticView ? 1 : state.opacity
      if (conclusion) {
        const reveal = staticView ? 0 : Math.min(1, Math.max(0, (elapsed - completionTime) / 600)) * opacity
        conclusion.style.opacity = String(reveal)
        conclusion.style.transform = `translateY(${(1 - reveal) * 6}px)`
      }
      const trailOpacity = (index: number) => getConnectionOpacity(time, trailTimings, index, flickerDuration, trailFadeDuration, stepDuration)
      const getPointOpacity = (index: number) => {
        const connected = timings.flatMap((timing, edge) =>
          edge > 0 && (edge === index || timing.parent === index) && time >= timing.start ? [trailOpacity(edge)] : [],
        )
        return opacity * (route.length === 1 && index === 0 ? 1 : Math.max(0, ...connected))
      }
      const cardWidth = Math.min(230 * newsScale, Math.max(0, visibleBounds.right - visibleBounds.left))
      const headlines = route.flatMap((coordinate, i) => {
        const arrival = i === 0 ? 0 : timings[i].ready
        const headlineOpacity = getHeadlineOpacity(time, arrival, getPointOpacity(i))
        if (headlineOpacity <= 0 || cardWidth < 120) return []
        const { x, y } = point(coordinate)
        const left = Math.max(visibleBounds.left, Math.min(x - cardWidth / 2, visibleBounds.right - cardWidth))
        const top = Math.max(visibleBounds.top, y - 108 * newsScale)
        if (window.innerWidth < 1200 && protectedBounds.some((rect) => left < rect.right + 8 && left + cardWidth > rect.left - 8 && top < rect.bottom + 8 && top + 100 * newsScale > rect.top - 8)) return []
        const story = getRelayHeadline(i, headlineCount, cycle, cieExample.headline)
        return [{ coordinate, headlineOpacity, story, key: `${cycle}:${i}` }]
      }).slice(-newsCards.length)
      newsCards.forEach((card, i) => {
        const headline = headlines[i]
        if (!headline) {
          card.style.opacity = '0'
          return
        }
        const { x, y } = point(headline.coordinate)
        const left = Math.max(visibleBounds.left, Math.min(x - cardWidth / 2, visibleBounds.right - cardWidth))
        card.style.width = `${cardWidth}px`
        card.style.left = `${left}px`
        card.style.setProperty('--headline-anchor', `${x - left}px`)
        card.style.top = `${Math.max(visibleBounds.top, y - 108 * newsScale)}px`
        card.style.opacity = String(headline.headlineOpacity)
        const label = card.querySelector<HTMLElement>('.hero-news-label')
        const headlineText = card.querySelector<HTMLElement>('.hero-news-text')
        if (card.dataset.storyKey !== headline.key) {
          if (label) label.textContent = headline.story.label
          if (headlineText) headlineText.textContent = headline.story.text
          card.dataset.storyKey = headline.key
        }
      })
      context.save()
      context.globalAlpha = opacity
      context.strokeStyle = '#ff7a1f'
      context.lineWidth = Math.max(1, Math.min(1.5, width / 1400))
      context.lineCap = 'round'
      context.shadowColor = 'rgba(255, 122, 31, 0.55)'
      context.shadowBlur = 6
      context.setLineDash([5, 5])

      for (let i = 1; i < route.length; i++) {
        const { parent, start: spreadStart } = timings[i]
        if (parent === null) continue
        const progress = Math.min(1, Math.max(0, (time - spreadStart - flickerDuration) / lineDuration))
        const segmentOpacity = opacity * trailOpacity(i)
        if (progress <= 0 || segmentOpacity <= 0) continue
        context.globalAlpha = segmentOpacity
        const start = point(route[parent])
        const end = point(route[i])
        const control = {
          x: (start.x + end.x) / 2,
          y: Math.max(visibleBounds.top, (start.y + end.y) / 2 - Math.min(height * 0.42, Math.abs(end.x - start.x) * 0.55 + 35)),
        }
        // De Casteljau's construction draws only the completed part of the curve.
        const cx = start.x + (control.x - start.x) * progress
        const cy = start.y + (control.y - start.y) * progress
        const px = (1 - progress) ** 2 * start.x + 2 * (1 - progress) * progress * control.x + progress ** 2 * end.x
        const py = (1 - progress) ** 2 * start.y + 2 * (1 - progress) * progress * control.y + progress ** 2 * end.y
        context.beginPath()
        context.moveTo(start.x, start.y)
        context.quadraticCurveTo(cx, cy, px, py)
        context.stroke()
      }

      const glyphTime = elapsed >= completionTime && elapsed < completionTime + holdDuration ? completionTime : elapsed
      const glyphFrame = Math.floor(glyphTime / 120)
      if (glyphFrame !== lastGlyphFrame || staticView) {
        lastGlyphFrame = glyphFrame
        const nextLetters = new Map<string, LetterState>()
        const setLetter = (x: number, y: number, character: string, strength: number, bold: boolean, targetOpacity = 1) => {
          const key = `${x},${y}`
          const cell = mapCellByKey.get(key)
          if (!cell || strength <= 0) return
          const previous = nextLetters.get(key)
          const baseOpacity = previous?.opacity ?? cell.opacity
          nextLetters.set(key, {
            character,
            opacity: baseOpacity + (Math.max(targetOpacity, baseOpacity) - baseOpacity) * strength,
            bold,
            strength: Math.max(previous?.strength ?? 0, strength),
          })
        }


        if (!staticView) {
          for (const { cell, startsAt } of infections) {
            const phase = time - startsAt
            if (phase < 0) continue
            const strength = Math.min(1, phase / 600) * opacity
            if (strength <= 0) continue
            let character = cell.character
            if (animatedMapCells.has(cell)) {
              const onset = getElapsedForSpreadTime(startsAt, settledTime, postFlightSpeed)
              const tick = getFlickerTick(Math.max(0, animationTime - onset), flickerDuration)
              const recoveryThreshold = ((cell.x * 73 + cell.y * 151) % 997) / 997
              if (opacity >= 1 || 1 - opacity < recoveryThreshold) {
                character = glyphs[(tick * 17 + cell.x * 11 + cell.y * 7 + cycle * 7) % glyphs.length]
              }
            }
            setLetter(cell.x, cell.y, character, strength, false, cell.opacity * 2)
          }
        }

        const animateSymbol = (coordinate: Point, phase: number, stableIndex: number, pointOpacity: number) => {
          if (phase < 0 || pointOpacity <= 0) return
          const tick = getFlickerTick(phase, flickerDuration)
          const index = staticView ? stableIndex : (tick * 17 + stableIndex * 11 + cycle * 7) % glyphs.length

          if (!staticView) {
            nearbyOffsets.forEach(([dx, dy], i) => {
              const nx = coordinate[0] + dx
              const ny = coordinate[1] + dy
              if (worldLand[ny]?.[nx] !== '1') return
              const nearby = point([nx, ny])
              if (nearby.x < visibleBounds.left || nearby.x > visibleBounds.right || nearby.y < visibleBounds.top || nearby.y > visibleBounds.bottom) return
              setLetter(nx, ny, glyphs[(tick * 7 + i * 13 + stableIndex) % glyphs.length], pointOpacity * (0.3 + ((tick + i) % 3) * 0.18), false, 0.7)
            })
          }

          setLetter(coordinate[0], coordinate[1], glyphs[index], pointOpacity * (!staticView && tick % 4 === 0 ? 0.55 : 1), true)
        }

        route.forEach((coordinate, i) => {
          const firstAppearance = i === 0 ? 0 : timings[i].ready
          if (time < firstAppearance) return
          const pointOpacity = getPointOpacity(i)
          const onset = getElapsedForSpreadTime(firstAppearance, settledTime, postFlightSpeed)
          animateSymbol(coordinate, Math.max(0, animationTime - onset), (cycle * 11 + i * 13 + 2) % glyphs.length, pointOpacity)
        })
        updateLetters(nextLetters)
      }
      context.restore()
    }

    const drawSettledRoute = () => {
      if (visiblePoints.length < 2) {
        draw(0, true)
        return
      }
      plan ??= buildPlan(currentCycle)
      draw(plan.settledTime, true)
    }

    const resize = () => {
      const bounds = canvas.getBoundingClientRect()
      if (width !== bounds.width || height !== bounds.height) {
        plan = undefined
        startTime = undefined
        elapsedBeforePause = 0
        lastGlyphFrame = -1
      }
      width = bounds.width
      height = bounds.height
      // Keep the larger desktop map from allocating an oversized canvas on high-density screens.
      const ratio = Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(8_000_000 / Math.max(1, width * height)))
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
      context.setTransform(ratio, 0, 0, ratio, 0, 0)
      updateVisiblePoints()
      if (motionPreference.matches) drawSettledRoute()
    }

    const frame = (now: number) => {
      startTime ??= now
      let elapsed = elapsedBeforePause + now - startTime
      if (plan && elapsed >= plan.cycleDuration) {
        currentCycle++
        plan = undefined
        startTime = now
        elapsedBeforePause = 0
        lastGlyphFrame = -1
        elapsed = 0
      }
      // The lines remain smooth at 30 fps, without repainting at every display refresh.
      if (now - lastDrawTime >= 1000 / 30 - 1) {
        draw(elapsed)
        lastDrawTime = now
      }
      animationFrame = window.requestAnimationFrame(frame)
    }

    const syncAnimation = () => {
      const shouldAnimate = heroVisible && !document.hidden && !motionPreference.matches
      if (!shouldAnimate && isAnimating) {
        window.cancelAnimationFrame(animationFrame)
        if (startTime !== undefined) elapsedBeforePause += performance.now() - startTime
        startTime = undefined
        isAnimating = false
      }
      if (motionPreference.matches && heroVisible) {
        updateVisiblePoints()
        drawSettledRoute()
      } else if (shouldAnimate && !isAnimating) {
        updateVisiblePoints()
        lastDrawTime = -Infinity
        isAnimating = true
        animationFrame = window.requestAnimationFrame(frame)
      }
    }

    const onScroll = () => {
      if (!heroVisible) return
      updateVisiblePoints()
      if (motionPreference.matches) drawSettledRoute()
    }

    const intersectionObserver = new IntersectionObserver(([entry]) => {
      heroVisible = entry.isIntersecting
      syncAnimation()
    })
    intersectionObserver.observe(hero)
    const observer = new ResizeObserver(resize)
    observer.observe(canvas)
    observer.observe(hero)
    hero.querySelectorAll('.hero-title, .hero-description, .hero-actions, .hero-example').forEach((element) => observer.observe(element))
    resize()
    syncAnimation()
    window.addEventListener('scroll', onScroll, { passive: true })
    window.addEventListener('resize', resize)
    motionPreference.addEventListener('change', syncAnimation)
    document.addEventListener('visibilitychange', syncAnimation)
    return () => {
      intersectionObserver.disconnect()
      observer.disconnect()
      if (conclusion) conclusion.style.opacity = '0'
      hideHeadlines()
      for (const key of activeLetters.keys()) restoreLetter(key)
      window.cancelAnimationFrame(animationFrame)
      window.removeEventListener('scroll', onScroll)
      window.removeEventListener('resize', resize)
      motionPreference.removeEventListener('change', syncAnimation)
      document.removeEventListener('visibilitychange', syncAnimation)
    }
  }, [])

  return (
    <>
      <div className="hero-map" aria-hidden="true">
        <canvas ref={canvasRef} className="hero-map-activity" />
        <svg className="hero-map-image" viewBox="0 0 1200 520" focusable="false">
          <g fill="#fff" fontFamily="ui-monospace, monospace" fontSize="10" fontWeight="400">
            {mapCells.map(({ x, y, character, opacity }) => (
              <text key={`${x},${y}`} className="hero-map-letter" data-cell={`${x},${y}`} x={x * 6} y={y * 10 + 9} fillOpacity={opacity}>{character}</text>
            ))}
          </g>
        </svg>
        <div ref={newsLayerRef} className="hero-news-layer">
          {[0, 1].map((index) => (
            <div key={index} className="hero-news-card">
              <span className="hero-news-label" />
              <span className="hero-news-text" />
            </div>
          ))}
        </div>
      </div>
    </>
  )
})
