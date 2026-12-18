import { relayHeadlineGroups } from './relayHeadlines.mjs'

// The public reference site's sample encoding and its original open source.
export const cieExample = {
  expression: 'can.hgp [sp] ukr.hsp',
  summary: 'Canada’s prime minister spoke with Ukraine’s president.',
  headline: 'Carney Speaks With Ukraine’s President Zelenskyy',
  source: 'Prime Minister of Canada',
  sourceUrl: 'https://www.pm.gc.ca/en/news/readouts/2026/12/02/prime-minister-carney-speaks-president-ukraine-volodymyr-zelenskyy',
} as const

// A concise, accessible transcript of the fictional relay stages.
export const relayFrames = [
  { label: 'Original source', text: cieExample.headline },
  ...relayHeadlineGroups.map((group) => ({ label: group.label, text: group.headlines[0] })),
]
