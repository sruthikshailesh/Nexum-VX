/**
 * Lexicons for the rules-based decision detector.
 *
 * Lowercase, easy to edit. A sentence is an OPEN question when it matches an
 * OPEN_MARKER; otherwise it is DECIDED when it matches a STRONG or WEAK marker.
 * Sentences that read as hypothetical are skipped entirely.
 */

/** Checked first: an open question always wins over "decided". */
export const OPEN_MARKERS = [
  'to be decided',
  'tbd',
  'undecided',
  'not decided',
  'yet to decide',
  'need to decide',
  'needs a decision',
  'open question',
  'still deciding',
  'to be determined',
  'decide later',
  'to be confirmed',
]

export const STRONG_MARKERS = [
  'decided',
  'decision',
  'agreed',
  'approved',
  'resolved to',
  'chose',
  'chosen',
  'selected',
  'going with',
  'will use',
  'will move',
  'will switch',
  'will adopt',
  'will replace',
  'standardise on',
  'standardize on',
]

export const WEAK_MARKERS = [
  'move to',
  'moved to',
  'switch to',
  'switched to',
  'migrate to',
  'migrated to',
  'in favour of',
  'in favor of',
  'replace with',
  'adopt',
]

/** A sentence matching one of these is not a decision at all. */
export const HYPOTHETICAL_MARKERS = [
  'considering',
  'might',
  'could',
  'may',
  'if we',
  'should we',
  'would it',
  'proposal to',
  'proposing',
  'what if',
]

/** Only these record types are scanned. Commits are evidence, not discussion. */
export const SCANNED_RECORD_TYPES = ['meeting', 'document', 'issue', 'pr', 'task']

/** Common words that never identify the subject of a decision. */
export const STOPWORDS = [
  'about',
  'after',
  'again',
  'against',
  'also',
  'because',
  'been',
  'before',
  'being',
  'between',
  'both',
  'does',
  'doing',
  'down',
  'during',
  'each',
  'from',
  'further',
  'have',
  'having',
  'here',
  'hers',
  'into',
  'itself',
  'just',
  'more',
  'most',
  'much',
  'must',
  'only',
  'other',
  'over',
  'same',
  'should',
  'some',
  'such',
  'than',
  'that',
  'their',
  'them',
  'then',
  'there',
  'these',
  'they',
  'this',
  'those',
  'through',
  'under',
  'until',
  'very',
  'were',
  'what',
  'when',
  'where',
  'which',
  'while',
  'will',
  'with',
  'would',
  'your',
]

/** Text used on every decision whose records do not evidence a deployment. */
export const DEPLOYMENT_CAVEAT =
  'Deployment: not evidenced in these records, so not claimed.'
