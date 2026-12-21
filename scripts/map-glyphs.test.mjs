import test from 'node:test'
import assert from 'node:assert/strict'
import { getCieMapGlyph, getSpreadMapGlyph } from '../src/mapGlyphs.mjs'
import { mapCieExamples } from '../src/mapCieExamples.mjs'

test('settled map rows repeat the complete CIE expression, including spaces', () => {
  const expression = 'can.hgp [sp] ukr.hsp'
  for (const y of [0, 1, 17]) {
    const start = (expression.length - (y * 7) % expression.length) % expression.length
    const row = Array.from({ length: expression.length }, (_, x) => getCieMapGlyph(expression, start + x, y)).join('')
    assert.equal(row, expression)
  }
})

test('characters stop flickering and remain CIE after the front passes', () => {
  const expression = 'can.hgp [sp] ukr.hsp'
  const glyphs = '0123456789'
  const x = 24
  const y = 8
  const settled = getCieMapGlyph(expression, x, y)
  assert.notEqual(getSpreadMapGlyph(expression, glyphs, x, y, 100, 1600, 0, 0), getSpreadMapGlyph(expression, glyphs, x, y, 100, 1600, 1, 0))
  for (const phase of [1600, 5000, 50000]) {
    for (const tick of [0, 1, 100]) {
      assert.equal(getSpreadMapGlyph(expression, glyphs, x, y, phase, 1600, tick, 3), settled)
    }
  }
})

test('settled rows include multiple complete CIE examples from the catalog', () => {
  const stream = mapCieExamples.join(' ')
  const row = Array.from({ length: stream.length }, (_, x) => getCieMapGlyph(stream, x, 0)).join('')
  assert.ok(mapCieExamples.length > 1)
  for (const expression of mapCieExamples) assert.ok(row.includes(expression))
})
