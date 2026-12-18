// Invented headlines illustrate increasingly confident retellings of one source.
export const relayHeadlineGroups = [
  {
    label: 'Fictional relay · 01',
    headlines: [
      'Canada Reaffirms Support in Call With Ukraine',
      'Carney and Zelenskyy Discuss Canada–Ukraine Ties',
      'Canadian and Ukrainian Leaders Hold Talks',
      'Canada Restates Support During Leaders’ Call',
      'Leaders Discuss Ongoing Canada–Ukraine Cooperation',
      'Carney Speaks With Ukraine’s President',
      'Ukraine Support in Focus During Leaders’ Call',
      'Canada and Ukraine Leaders Discuss Relations',
      'Canada Reiterates Support in Talks With Ukraine',
    ],
  },
  {
    label: 'Fictional relay · 02',
    headlines: [
      'Leaders Discuss Possibility of New Ukraine Aid',
      'Canada and Ukraine Consider Further Support',
      'Talks Raise Prospect of a New Aid Package',
      'New Ukraine Support Said to Be Under Discussion',
      'Canada Weighs More Aid After Ukraine Talks',
      'Leaders Explore Options for Additional Support',
      'Canada Considers Fresh Assistance for Ukraine',
      'Ukraine Talks Prompt Discussion of New Aid',
      'Further Canadian Aid Could Follow Leaders’ Call',
    ],
  },
  {
    label: 'Fictional relay · 03',
    headlines: [
      'Canada Said to Be Preparing New Ukraine Aid',
      'New Aid Package Reportedly Taking Shape',
      'Canada Expected to Announce Further Support',
      'Leaders’ Talks Point Toward Fresh Aid Package',
      'Ukraine Assistance Plan Said to Be Advancing',
      'Canada Moves Toward New Support for Ukraine',
      'New Canadian Aid Package Appears Likely',
      'Further Ukraine Support Expected After Talks',
      'Canada’s Next Aid Package Reportedly Nears',
    ],
  },
  {
    label: 'Fictional relay · 04',
    headlines: [
      'Canada Commits to New Ukraine Aid Package',
      'Leaders Agree on Fresh Canadian Aid for Ukraine',
      'Canada Announces Additional Ukraine Support',
      'New Ukraine Aid Secured After Leaders’ Call',
      'Canada Pledges Further Assistance to Ukraine',
      'Carney Confirms New Package for Ukraine',
      'Canada and Ukraine Finalize New Aid Deal',
      'Fresh Canadian Support for Ukraine Confirmed',
      'Leaders Reach Agreement on New Canadian Aid',
    ],
  },
]

/** Give every point in one route a distinct illustrative headline. */
export function getRelayHeadline(pointIndex, pointCount, cycle, originalHeadline) {
  if (pointIndex === 0 || pointCount <= 1) return { label: 'Original source', text: originalHeadline }
  const lastIndex = pointCount - 1
  const groupIndex = Math.min(relayHeadlineGroups.length - 1, Math.ceil(pointIndex * relayHeadlineGroups.length / lastIndex) - 1)
  const group = relayHeadlineGroups[groupIndex]
  const firstIndex = Math.floor(groupIndex * lastIndex / relayHeadlineGroups.length) + 1
  const variant = (pointIndex - firstIndex + cycle) % group.headlines.length
  return { label: group.label, text: group.headlines[variant] }
}
