import test from 'node:test'
import assert from 'node:assert/strict'
import { createInfectionSchedule, getInfectionTime, getSpreadState } from '../src/spreadLogic.mjs'
import { buildDuration, createMapRain, fallDuration, getCellRainStrength, getFallingLetterY, getSandSurface, rainStart, settleDuration } from '../src/mapRain.mjs'

test('falling CIE builds the map from the bottom up and comes to rest', () => {
  const cells = [{ x: 42, y: 0 }, { x: 42, y: 20 }, { x: 120, y: 0 }]
  const { arrivals, fullTime } = createMapRain(cells)
  assert.ok(arrivals[1].startsAt < arrivals[0].startsAt)
  assert.ok(arrivals.every(({ startsAt }) => startsAt >= fallDuration && startsAt + settleDuration <= fullTime))
  assert.notEqual(getFallingLetterY(fallDuration - 1, 0), null)
  assert.equal(getFallingLetterY(fallDuration + buildDuration, 0), null)
})

test('the rising sand surface forms peaks and valleys and fills the map', () => {
  const surfaces = Array.from({ length: 200 }, (_, column) => getSandSurface(column, 0.5))
  assert.ok(Math.max(...surfaces) - Math.min(...surfaces) > 60)
  for (const column of [0, 20, 70, 150]) {
    assert.ok(getSandSurface(column, 0) >= 520)
    assert.ok(getSandSurface(column, 1) <= 0)
    for (let i = 1; i <= 100; i++) {
      assert.ok(getSandSurface(column, i / 100) < getSandSurface(column, (i - 1) / 100))
    }
  }
})

test('falling characters move at a constant speed between drops', () => {
  const column = 0
  const start = rainStart(column) + 250
  const first = getFallingLetterY(start, column)
  const next = getFallingLetterY(start + 100, column)
  assert.notEqual(first, null)
  assert.notEqual(next, null)
  assert.ok(Math.abs(next - first - 100 * 520 / fallDuration) < 1e-10)
})

test('the additional stream follows the first at the same steady speed', () => {
  const column = 0
  const firstStart = rainStart(column) + 250
  const secondStart = firstStart + fallDuration / 2
  assert.equal(getFallingLetterY(secondStart, column, 1), getFallingLetterY(firstStart, column))
})

test('falling streams light existing cells only near the falling position', () => {
  assert.equal(getCellRainStrength(10, 1000, 4000, 109), 1)
  assert.equal(getCellRainStrength(10, 1000, 4000, 150), 0)
  assert.equal(getCellRainStrength(10, 1000, 4000, null), 0)
  assert.equal(getCellRainStrength(10, 4000 + settleDuration, 4000, null), 1)
})

test('spread reaches every map cell from its earliest available carrier', () => {
  const cells = [{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 10, y: 0 }]
  const result = createInfectionSchedule(cells, [[0, 0], [10, 0]], [{ start: 0 }, { start: 1000 }], 30, 1600, 2000)
  assert.deepEqual(result.infections.map(({ startsAt }) => startsAt), [0, 180, 1000])
  assert.equal(result.fullTime, 3600)
  assert.ok(result.infections.every(({ startsAt }) => startsAt < result.fullTime))
})

test('a destination can be rejected if it is infected before the carrier arrives', () => {
  const route = [[0, 0]]
  const timings = [{ start: 0 }]
  const arrival = 500
  assert.ok(getInfectionTime({ x: 1, y: 0 }, route, timings, 80) <= arrival)
  assert.ok(getInfectionTime({ x: 3, y: 0 }, route, timings, 80) > arrival)
})

test('a completed spread freezes, holds, fades and completes', () => {
  const state = (elapsed) => getSpreadState(elapsed, 4000, 3500, 3000)
  assert.deepEqual(state(2000), { simulationTime: 2000, opacity: 1, finished: false })
  assert.deepEqual(state(6000), { simulationTime: 4000, opacity: 1, finished: false })
  assert.deepEqual(state(9000), { simulationTime: 4000, opacity: 0.5, finished: false })
  assert.deepEqual(state(10500), { simulationTime: 4000, opacity: 0, finished: true })
})

test('carrier routes only arrive at places not reached by any other carrier', async () => {
  const { createCarrierRoute, createSpreadTimings } = await import('../src/spreadLogic.mjs')
  const candidates = []
  for (let y = 4; y <= 44; y += 10) {
    for (let x = 4; x <= 184; x += 20) candidates.push([x, y])
  }
  const timings = createSpreadTimings(12, 2350, 1800)
  const { route, infectionTimings } = createCarrierRoute(candidates, timings, 0, 200, 1600, 693, 80)
  assert.ok(route.length > 2, 'the spread should find multiple destinations')
  for (let i = 1; i < route.length; i++) {
    const otherRoute = route.filter((_, j) => j !== i)
    const otherTimings = infectionTimings.filter((_, j) => j !== i)
    const [x, y] = route[i]
    assert.ok(getInfectionTime({ x, y }, otherRoute, otherTimings, 80) > timings[i].ready)
  }
})

test('the spread stops choosing destinations if all available places are already infected', async () => {
  const { createCarrierRoute, createSpreadTimings } = await import('../src/spreadLogic.mjs')
  const timings = createSpreadTimings(2, 2350, 1800)
  const { route } = createCarrierRoute([[0, 0], [1, 0]], timings, 0, 120, 1200, 520, 80)
  assert.deepEqual(route, [[0, 0]])
})


test('no more than two connection lines are visible', async () => {
  const { createSpreadTimings, getConnectionOpacity } = await import('../src/spreadLogic.mjs')
  const timings = createSpreadTimings(36, 2350, 1800)
  for (let i = 2; i < timings.length; i++) {
    assert.ok(timings[i].start - timings[i - 1].start >= 1800)
    assert.ok(timings[i].start >= timings[timings[i].parent].ready)
  }
  const end = timings.at(-1).ready + 10000
  for (let time = 0; time <= end; time += 25) {
    const visible = timings.slice(1).filter((timing, offset) =>
      time > timing.start + 1600 && getConnectionOpacity(time, timings, offset + 1, 1600, 1800, 2350) > 0,
    )
    assert.ok(visible.length <= 2, `${visible.length} lines visible at ${time}ms`)
  }
})


test('carrier selection prefers a more distant uninfected destination', async () => {
  const { createCarrierRoute, createSpreadTimings } = await import('../src/spreadLogic.mjs')
  const timings = createSpreadTimings(2, 2350, 1800)
  const { route } = createCarrierRoute([[0, 0], [30, 0], [100, 0]], timings, 0, 120, 1200, 520, 80)
  assert.deepEqual(route, [[0, 0], [100, 0]])
})


test('the flicker starts at a quarter-second interval and caps its speed', async () => {
  const { getFlickerTick } = await import('../src/spreadLogic.mjs')
  assert.equal(getFlickerTick(249, 1600), 0)
  assert.equal(getFlickerTick(250, 1600), 1)
  const firstSecondAtFullSpeed = getFlickerTick(2600, 1600) - getFlickerTick(1600, 1600)
  const nextSecondAtFullSpeed = getFlickerTick(3600, 1600) - getFlickerTick(2600, 1600)
  assert.ok(firstSecondAtFullSpeed >= 17 && firstSecondAtFullSpeed <= 19)
  assert.ok(Math.abs(firstSecondAtFullSpeed - nextSecondAtFullSpeed) <= 1)
})


test('flights slow as land becomes infected and stop when coverage is complete', async () => {
  const { createCarrierRoute, createSpreadTimings } = await import('../src/spreadLogic.mjs')
  const candidates = []
  for (let y = 4; y <= 44; y += 10) {
    for (let x = 4; x <= 184; x += 20) candidates.push([x, y])
  }
  const cells = candidates.map(([x, y]) => ({ x, y }))
  const planned = createSpreadTimings(36, 2350, 3000)
  const progress = { cells, baseInterval: 3000, maxInterval: 8000, stepDuration: 2350 }
  const { route, timings } = createCarrierRoute(candidates, planned, 0, 200, 1600, 693, 80, progress)
  assert.ok(route.length > 3, 'the spread should make multiple flights')
  const intervals = timings.slice(2).map((timing, i) => timing.start - timings[i + 1].start)
  assert.ok(intervals.some((interval) => interval > progress.baseInterval))
  assert.ok(intervals.every((interval, i) => i === 0 || interval >= intervals[i - 1]))
  const complete = { ...progress, cells: [{ x: 0, y: 0 }] }
  const stopped = createCarrierRoute([[0, 0], [100, 0]], planned, 0, 120, 1200, 520, 80, complete)
  assert.deepEqual(stopped.route, [[0, 0]])
})


test('the illustrative relay advances with the spread and stops at its final stage', async () => {
  const { getRelayStage } = await import('../src/spreadLogic.mjs')
  assert.equal(getRelayStage(0, 9000), 0)
  assert.equal(getRelayStage(3000, 9000), 1)
  assert.equal(getRelayStage(6000, 9000), 2)
  assert.equal(getRelayStage(12000, 9000), 2)
  assert.equal(getRelayStage(5000, 10000, 5), 2)
  assert.equal(getRelayStage(10000, 10000, 5), 4)
})


test('a headline appears only after its destination has been reached', async () => {
  const { getHeadlineOpacity } = await import('../src/spreadLogic.mjs')
  assert.equal(getHeadlineOpacity(999, 1000, 1), 0)
  assert.equal(getHeadlineOpacity(1000, 1000, 1), 0)
  assert.equal(getHeadlineOpacity(1350, 1000, 1), 1)
  assert.equal(getHeadlineOpacity(1400, 1000, 0.4), 0.4)
})


test('every point in a route receives a distinct illustrative headline', async () => {
  const { getRelayHeadline, relayHeadlineGroups } = await import('../src/relayHeadlines.mjs')
  for (let count = 2; count <= 36; count++) {
    for (let cycle = 0; cycle < 12; cycle++) {
      const stories = Array.from({ length: count }, (_, i) => getRelayHeadline(i, count, cycle, 'Original headline'))
      assert.equal(new Set(stories.map(({ text }) => text)).size, count)
      assert.ok(stories.slice(1).every(({ label }) => label.startsWith('Fictional')))
    }
  }
  const headlines = relayHeadlineGroups.flatMap(({ headlines }) => headlines)
  assert.equal(new Set(headlines).size, headlines.length)
})

test('the story starts in Canada, reaches Ukraine, and then spreads from Ukraine', async () => {
  const { createCarrierRoute, createSpreadTimings } = await import('../src/spreadLogic.mjs')
  const canada = [64, 9]
  const ukraine = [114, 8]
  const candidates = [[180, 20], ukraine, [20, 25], canada, [150, 35], [90, 30]]
  const cells = candidates.map(([x, y]) => ({ x, y }))
  const timings = createSpreadTimings(6, 2700, 4500)
  const progress = { cells, baseInterval: 4500, maxInterval: 12000, stepDuration: 2700, preferredRoute: [canada, ukraine] }
  const result = createCarrierRoute(candidates, timings, 4, 160, 1600, 693, 120, progress)
  assert.deepEqual(result.route.slice(0, 2), [canada, ukraine])
  assert.ok(result.route.length > 2)
  assert.equal(result.timings[1].parent, 0)
  assert.equal(result.timings[2].parent, 1)
})


test('the remaining spread accelerates after the final flight and still holds and fades', async () => {
  const { getElapsedForSpreadTime, getSpreadState } = await import('../src/spreadLogic.mjs')
  assert.equal(getElapsedForSpreadTime(3000, 4000, 3), 3000)
  assert.equal(getElapsedForSpreadTime(7000, 4000, 3), 5000)
  const fractionalEnd = 42379.03543187743
  const fractionalFinish = getElapsedForSpreadTime(fractionalEnd, 19000, 3)
  assert.equal(getSpreadState(fractionalFinish, fractionalEnd, 3500, 3000, 19000, 3).simulationTime, fractionalEnd)
  assert.deepEqual(getSpreadState(5000, 10000, 3500, 3000, 4000, 3), { simulationTime: 7000, opacity: 1, finished: false })
  assert.deepEqual(getSpreadState(8000, 10000, 3500, 3000, 4000, 3), { simulationTime: 10000, opacity: 1, finished: false })
  assert.deepEqual(getSpreadState(11000, 10000, 3500, 3000, 4000, 3), { simulationTime: 10000, opacity: 0.5, finished: false })
  assert.deepEqual(getSpreadState(12500, 10000, 3500, 3000, 4000, 3), { simulationTime: 10000, opacity: 0, finished: true })
})


test('the remaining spread finishes within a second after the last flight', async () => {
  const { getElapsedForSpreadTime, getPostFlightSpeed } = await import('../src/spreadLogic.mjs')
  for (const remaining of [0, 1000, 10000, 90000]) {
    const lastFlight = 20000
    const fullTime = lastFlight + remaining
    const speed = getPostFlightSpeed(fullTime, lastFlight)
    assert.ok(speed >= 12)
    assert.ok(getElapsedForSpreadTime(fullTime, lastFlight, speed) - lastFlight <= 900)
  }
})


test('the final flight and its infection seed are omitted while the opening remains', async () => {
  const { omitFinalFlight } = await import('../src/spreadLogic.mjs')
  const plan = {
    route: [[64, 9], [114, 8], [140, 16]],
    infectionTimings: [{ start: 0 }, { start: 2700 }, { start: 7200 }],
    timings: [
      { parent: null, start: 0, ready: 0 },
      { parent: 0, start: 0, ready: 2700 },
      { parent: 1, start: 4500, ready: 7200 },
    ],
  }
  const shortened = omitFinalFlight(plan)
  assert.deepEqual(shortened.route, [[64, 9], [114, 8]])
  assert.deepEqual(shortened.infectionTimings, [{ start: 0 }, { start: 2700 }])
  assert.equal(shortened.timings.length, 2)
  assert.deepEqual(omitFinalFlight(shortened), shortened)
})

test('removing the final flight preserves the preceding headline and animation timing', async () => {
  const { getConnectionOpacity, getElapsedForSpreadTime, getPostFlightSpeed, getPreservedSpreadTiming } = await import('../src/spreadLogic.mjs')
  const timings = [
    { parent: null, start: 0, ready: 0 },
    { parent: 0, start: 0, ready: 2700 },
    { parent: 1, start: 4500, ready: 7200 },
    { parent: 1, start: 11000, ready: 13700 },
  ]
  const settledTime = timings.at(-1).ready
  const originalFullTime = 18000
  const { fullTime, speed } = getPreservedSpreadTiming(originalFullTime, 26000, settledTime)
  const originalEnd = getElapsedForSpreadTime(originalFullTime, settledTime, getPostFlightSpeed(originalFullTime, settledTime))
  assert.equal(getElapsedForSpreadTime(fullTime, settledTime, speed), originalEnd)
  assert.equal(fullTime, 26000, 'the map still becomes fully infected without the final carrier')
  assert.equal(getConnectionOpacity(8000, timings, 2, 1600, 2700, 2700), 1)
  assert.ok(getConnectionOpacity(12000, timings, 1, 1600, 2700, 2700) > 0)
  assert.equal(getConnectionOpacity(12000, timings.slice(0, -1), 1, 1600, 2700, 2700), 0)
})
