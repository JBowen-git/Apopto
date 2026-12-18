export const relayHeadlineGroups: ReadonlyArray<{ label: string; headlines: readonly string[] }>

export function getRelayHeadline(
  pointIndex: number,
  pointCount: number,
  cycle: number,
  originalHeadline: string,
): { label: string; text: string }
