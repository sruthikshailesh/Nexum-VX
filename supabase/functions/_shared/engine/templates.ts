export const T = {
  deploymentCaveat: 'Deployment: not evidenced in these records, so not claimed.',
  outdatedDoc: {
    title: (docTitle: string, subject: string) => `${docTitle} may be outdated: ${subject} removal recorded`,
    summary: (hasArchitecture: boolean) =>
      hasArchitecture
        ? 'The older architecture document appears outdated based on later records.'
        : 'The older document appears outdated based on later records.',
    recommendedAction: (docRef: string, subject: string) => `Update ${docRef} to reflect the removal of ${subject}.`,
  },
  ownerMismatch: {
    summary: 'Sources disagree about who owns this work.',
    recommendedAction: (a: string, b: string) => `Confirm who owns this work (${a} or ${b}) and update the record that is out of date.`,
  },
  blockedDependency: {
    unknown: (a: string, b: string) => `${a} is blocked by ${b}, which has no record.`,
    partial: (a: string, b: string, status: string) => `${a} is blocked by ${b} (${status}).`,
    conflicting: (b: string, status: string, a: string) => `${b} is ${status} but ${a} still shows as blocked.`,
    cycle: (refs: string[]) => `Blocked dependency cycle: ${refs.join(' -> ')}.`,
  },
  missingRationale: {
    title: (keywords: string) => `Why was ${keywords} logic changed?`,
    openQuestion: (keywords: string) => `Why was ${keywords} changed?`,
    summary: 'The records show what changed, but not why. NEXUM does not invent the developer\'s reasoning.',
    recommendedAction: (owners: string) => (owners ? `Ask ${owners}.` : 'Ask the task owner and the developer who made the change.'),
  },
  incompleteWork: {
    openQuestion: (title: string) => `Is the work in ${title} complete?`,
    conflicting: (status: string, prRef: string) => `marked ${status} but ${prRef} is not merged`,
    partialMerged: (ref: string) => `code merged, ${ref} still open`,
    caveat: 'Known facts only. Nothing here confirms the work is complete.',
  },
  verifiedResolution: {
    summary: 'Issue closed and implementing PR merged. Records agree.',
  },
}