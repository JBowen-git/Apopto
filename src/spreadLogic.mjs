/** Schedule branches in arrival order so future carriers cannot reach earlier destinations first. */
export function createSpreadTimings(count, stepDuration, launchInterval) {
  const timings = [{ parent: null, start: 0, ready: 0 }]
  for (let i = 1; i < count; i++) {
    // The first connection goes from Canada to Ukraine; later branches grow from Ukraine.
    const parent = Math.floor(i / 2)
    const nextLaunch = timings[i - 1].start + (i === 1 ? 0 : launchInterval)
    const start = Math.max(timings[parent].ready, nextLaunch)
    timings.push({ parent, start, ready: start + stepDuration })
  }
  return timings
}

/** Fade an older connection before a third line starts drawing. */
export function getConnectionOpacity(time, timings, index, flickerDuration, fadeDuration, stepDuration) {
  const start = timings[index].start
  const replacement = timings[index + 2]
  const fadeStart = replacement
    ? Math.max(start + flickerDuration, replacement.start + flickerDuration - fadeDuration)
    : start + 3 * stepDuration
  return Math.max(0, Math.min(1, 1 - (time - fadeStart) / fadeDuration))
}

/** Find when the earliest carrier reaches a map position. */
export function getInfectionTime(cell, route, timings, travelTime) {
  return Math.min(...route.map(([x, y], i) =>
    timings[i].start + Math.hypot((cell.x - x) * 6, (cell.y - y) * 10) * travelTime,
  ))
}

/** Choose visible, distinct destinations not infected by the time their carrier arrives. */
export function createCarrierRoute(candidates, timings, cycle, minimumDistance, width, height, travelTime, progress) {
  const route = []
  const infectionTimings = []
  const scheduled = timings.map((timing) => ({ ...timing }))
  const arrivalTimes = progress ? new Float64Array(progress.cells.length).fill(Infinity) : null
  const coverageAt = (time) => {
    let infected = 0
    for (const arrival of arrivalTimes) if (arrival <= time) infected++
    return infected / arrivalTimes.length
  }
  const chosen = new Set()
  const preferred = progress?.preferredRoute ?? []
  const indexOfPoint = ([x, y]) => candidates.findIndex((candidate) => candidate[0] === x && candidate[1] === y)
  let index = preferred.length ? indexOfPoint(preferred[0]) : (cycle * 37) % candidates.length

  for (let i = 0; i < Math.min(scheduled.length, candidates.length); i++) {
    if (i > 0) {
      const parent = scheduled[i].parent
      if (parent === null) break
      if (progress) {
        const previous = scheduled[i - 1]
        const coverage = coverageAt(previous.ready)
        const interval = Math.round(progress.baseInterval + coverage * (progress.maxInterval - progress.baseInterval))
        const start = i === 1 ? 0 : Math.max(scheduled[parent].ready, previous.start + interval)
        scheduled[i] = { parent, start, ready: start + progress.stepDuration }
        if (coverageAt(start) >= 1) break
      }
      const previous = route[parent]
      let fallback = -1
      let bestScore = -Infinity
      const toPixels = ([x, y]) => ({ x: x / 200 * width, y: y / 52 * height })
      const previousPixel = toPixels(previous)
      const recentPoints = route.slice(-6).map(toPixels)
      const midpoint = (a, b) => ({
        x: (a.x + b.x) / 2,
        y: (a.y + b.y) / 2 - Math.min(height * 0.42, Math.abs(b.x - a.x) * 0.55 + 35) / 2,
      })
      const recentMidpoints = route.slice(1).map((destination, edge) => {
        const origin = route[scheduled[edge + 1].parent]
        return midpoint(toPixels(origin), toPixels(destination))
      }).slice(-4)
      const required = preferred[i]
      const requiredIndex = required ? indexOfPoint(required) : -1
      if (required && requiredIndex < 0) break
      let candidateIndex = required ? requiredIndex : (index + Math.max(1, Math.floor(candidates.length * 0.47)) + i * 13) % candidates.length
      const attemptsLimit = required ? 1 : candidates.length
      for (let attempts = 0; attempts < attemptsLimit; attempts++) {
        if (!chosen.has(candidateIndex)) {
          const [x, y] = candidates[candidateIndex]
          if (getInfectionTime({ x, y }, route, infectionTimings, travelTime) > scheduled[i].ready) {
            const candidate = toPixels([x, y])
            const distance = Math.hypot(candidate.x - previousPixel.x, candidate.y - previousPixel.y)
            const nearestPoint = Math.min(...recentPoints.map((recent) => Math.hypot(candidate.x - recent.x, candidate.y - recent.y)))
            const candidateMidpoint = midpoint(previousPixel, candidate)
            const nearestLine = recentMidpoints.length
              ? Math.min(...recentMidpoints.map((recent) => Math.hypot(candidateMidpoint.x - recent.x, candidateMidpoint.y - recent.y)))
              : minimumDistance
            const cap = minimumDistance * 3
            const score = (distance >= minimumDistance ? minimumDistance * 10 : 0)
              + Math.min(distance, cap) * 0.35
              + Math.min(nearestPoint, cap) * 1.6
              + Math.min(nearestLine, cap)
            if (score > bestScore) {
              fallback = candidateIndex
              bestScore = score
            }
          }
        }
        candidateIndex = (candidateIndex + 1) % candidates.length
      }
      index = fallback
    }
    if (index < 0) break
    chosen.add(index)
    route.push(candidates[index])
    const seedStart = i === 0 ? 0 : scheduled[i].ready
    infectionTimings.push({ start: seedStart })
    if (progress) {
      const [x, y] = route[i]
      progress.cells.forEach((cell, cellIndex) => {
        const reachesAt = seedStart + Math.hypot((cell.x - x) * 6, (cell.y - y) * 10) * travelTime
        arrivalTimes[cellIndex] = Math.min(arrivalTimes[cellIndex], reachesAt)
      })
    }
  }
  return { route, infectionTimings, timings: scheduled.slice(0, route.length) }
}

/** Drop the final planned flight while retaining the Canada-to-Ukraine opening. */
export function omitFinalFlight(plan) {
  const count = plan.route.length > 2 ? plan.route.length - 1 : plan.route.length
  return {
    route: plan.route.slice(0, count),
    infectionTimings: plan.infectionTimings.slice(0, count),
    timings: plan.timings.slice(0, count),
  }
}

/** Build the time at which each land cell is reached by its earliest carrier. */
export function createInfectionSchedule(cells, route, timings, travelTime, flickerDuration, settledTime) {
  const infections = cells.map((cell) => ({
    cell,
    startsAt: getInfectionTime(cell, route, timings, travelTime),
  }))
  const fullTime = Math.max(settledTime, ...infections.map((infection) => infection.startsAt)) + flickerDuration
  return { infections, fullTime }
}

/** Finish the remaining spread quickly, even when the uncovered area is large. */
export function getPostFlightSpeed(fullTime, lastFlightTime) {
  return Math.max(12, Math.max(0, fullTime - lastFlightTime) / 900)
}

/** Preserve the original end time while completing the spread without the removed carrier. */
export function getPreservedSpreadTiming(originalFullTime, remainingFullTime, settledTime) {
  const originalSpeed = getPostFlightSpeed(originalFullTime, settledTime)
  const originalDuration = (originalFullTime - settledTime) / originalSpeed
  const fullTime = Math.max(originalFullTime, remainingFullTime)
  return { fullTime, speed: originalDuration > 0 ? (fullTime - settledTime) / originalDuration : originalSpeed }
}

/** Convert simulated spread time back to elapsed time after the last flight. */
export function getElapsedForSpreadTime(time, accelerationStart, speed) {
  return time <= accelerationStart ? time : accelerationStart + (time - accelerationStart) / speed
}

/** Speed the remaining spread after flights, then freeze, hold and fade it. */
export function getSpreadState(elapsed, fullTime, holdDuration, fadeDuration, accelerationStart = fullTime, speed = 1) {
  const completionTime = getElapsedForSpreadTime(fullTime, accelerationStart, speed)
  const cycleDuration = completionTime + holdDuration + fadeDuration
  const simulationTime = elapsed <= accelerationStart
    ? elapsed
    : accelerationStart + (elapsed - accelerationStart) * speed
  return {
    simulationTime: elapsed >= completionTime ? fullTime : Math.min(simulationTime, fullTime),
    opacity: Math.max(0, Math.min(1, (cycleDuration - elapsed) / fadeDuration)),
    finished: elapsed >= cycleDuration,
  }
}

/** Begin with a quarter-second interval, then accelerate smoothly to a capped rate. */
export function getFlickerTick(phase, rampDuration) {
  const seconds = Math.max(0, phase) / 1000
  const rampSeconds = rampDuration / 1000
  const firstInterval = 0.25
  const acceleration = 1.57
  const rampTicks = (rampSeconds / firstInterval) ** acceleration
  const maximumRate = acceleration * rampTicks / rampSeconds
  return Math.floor(seconds < rampSeconds
    ? (seconds / firstInterval) ** acceleration
    : rampTicks + (seconds - rampSeconds) * maximumRate)
}

/** Advance an illustrative relay as the map-wide spread progresses. */
export function getRelayStage(time, fullTime, stageCount = 3) {
  if (fullTime <= 0 || stageCount <= 1) return 0
  return Math.min(stageCount - 1, Math.max(0, Math.floor(time / fullTime * stageCount)))
}

/** Show a headline only after its point has been reached. */
export function getHeadlineOpacity(time, arrivalTime, pointOpacity) {
  return Math.max(0, Math.min(1, (time - arrivalTime) / 350)) * Math.max(0, Math.min(1, pointOpacity))
}
