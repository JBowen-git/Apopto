export const mapHeight: number
export const fallDuration: number
export const buildDuration: number
export const settleDuration: number
export function rainStart(column: number): number
export function getSandSurface(column: number, progress: number): number
export function getFallingLetterY(elapsed: number, column: number, stream?: number): number | null
export function getCellRainStrength(row: number, elapsed: number, startsAt: number, fallingY: number | null): number
export function createMapRain<T extends { x: number; y: number }>(cells: T[]): {
  arrivals: Array<{ cell: T; startsAt: number }>
  fullTime: number
}
