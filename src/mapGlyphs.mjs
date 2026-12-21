/** Repeat a stream of encodings across each row, offsetting neighboring rows. */
export function getCieMapGlyph(expression, x, y) {
  return expression[(x + y * 7) % expression.length]
}

/** Flicker only near the advancing front, then retain the encoded character. */
export function getSpreadMapGlyph(expression, glyphs, x, y, phase, settleDuration, tick, cycle) {
  if (phase >= settleDuration) return getCieMapGlyph(expression, x, y)
  return glyphs[(tick * 17 + x * 11 + y * 7 + cycle * 7) % glyphs.length]
}
