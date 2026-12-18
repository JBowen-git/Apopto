export type SpreadTiming = { parent: number | null; start: number; ready: number }

export function createSpreadTimings(count: number, stepDuration: number, launchInterval: number): SpreadTiming[]
export function getConnectionOpacity(
  time: number,
  timings: ReadonlyArray<SpreadTiming>,
  index: number,
  flickerDuration: number,
  fadeDuration: number,
  stepDuration: number,
): number

export function createCarrierRoute(
  candidates: ReadonlyArray<readonly [number, number]>,
  timings: ReadonlyArray<SpreadTiming>,
  cycle: number,
  minimumDistance: number,
  width: number,
  height: number,
  travelTime: number,
  progress?: {
    cells: ReadonlyArray<{ x: number; y: number }>
    baseInterval: number
    maxInterval: number
    stepDuration: number
    preferredRoute?: ReadonlyArray<readonly [number, number]>
  },
): { route: Array<readonly [number, number]>; infectionTimings: Array<{ start: number }>; timings: SpreadTiming[] }

export function omitFinalFlight(plan: {
  route: Array<readonly [number, number]>
  infectionTimings: Array<{ start: number }>
  timings: SpreadTiming[]
}): {
  route: Array<readonly [number, number]>
  infectionTimings: Array<{ start: number }>
  timings: SpreadTiming[]
}

export function getInfectionTime(
  cell: { x: number; y: number },
  route: ReadonlyArray<readonly [number, number]>,
  timings: ReadonlyArray<{ start: number }>,
  travelTime: number,
): number

export function createInfectionSchedule<T extends { x: number; y: number }>(
  cells: T[],
  route: ReadonlyArray<readonly [number, number]>,
  timings: ReadonlyArray<{ start: number }>,
  travelTime: number,
  flickerDuration: number,
  settledTime: number,
): { infections: Array<{ cell: T; startsAt: number }>; fullTime: number }

export function getPostFlightSpeed(fullTime: number, lastFlightTime: number): number
export function getPreservedSpreadTiming(originalFullTime: number, remainingFullTime: number, settledTime: number): { fullTime: number; speed: number }
export function getElapsedForSpreadTime(time: number, accelerationStart: number, speed: number): number

export function getSpreadState(
  elapsed: number,
  fullTime: number,
  holdDuration: number,
  fadeDuration: number,
  accelerationStart?: number,
  speed?: number,
): { simulationTime: number; opacity: number; finished: boolean }

export function getFlickerTick(phase: number, rampDuration: number): number

export function getRelayStage(time: number, fullTime: number, stageCount?: number): number

export function getHeadlineOpacity(time: number, arrivalTime: number, pointOpacity: number): number
