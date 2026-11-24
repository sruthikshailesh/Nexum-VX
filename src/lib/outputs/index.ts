import type { DocKind } from '@/types/database'
import { buildAgentContext } from './agentContext'
import { buildFeatureBriefs } from './featureBriefs'
import { buildHandover } from './handover'
import type { GenerationInput, GeneratedDocument } from './types'

export { buildAgentContext } from './agentContext'
export { buildFeatureBriefs } from './featureBriefs'
export { buildHandover } from './handover'
export {
  computeSourceHash,
  computeSourceHashParts,
  formatOutputDate,
  isDocumentStale,
  outputFilename,
  RECORD_TYPE_LABEL,
  RECORD_TYPE_PLURAL,
  recordContentHash,
  stableStringify,
  staleByKindFromLatest,
  STATE_TOKEN,
} from './shared'
export type { SourceHashDecision, SourceHashFinding, SourceHashParts } from './shared'
export type {
  GenerationInput,
  OutputDecision,
  GeneratedDocument,
  OutputEvidence,
  OutputKind,
  OutputProject,
  OutputRecord,
  OutputRelation,
  OutputStats,
  ReviewedFinding,
} from './types'

/** Builds the document for a kind. Pure: same input, byte-identical output. */
export function buildDocument(kind: DocKind, input: GenerationInput): GeneratedDocument {
  switch (kind) {
    case 'handover':
      return buildHandover(input)
    case 'feature_doc':
      return buildFeatureBriefs(input)
    case 'agent_context':
      return buildAgentContext(input)
  }
}

export const OUTPUT_KINDS: DocKind[] = ['handover', 'feature_doc', 'agent_context']

export const OUTPUT_LABELS: Record<DocKind, string> = {
  handover: 'Developer handover',
  feature_doc: 'Feature briefs',
  agent_context: 'Agent context file',
}

export const OUTPUT_DESCRIPTIONS: Record<DocKind, string> = {
  handover: 'What changed, what is unfinished and what the next owner must know.',
  feature_doc: 'One brief per work thread, with its timeline, evidence and open questions.',
  agent_context: 'Compact, machine-friendly context a coding agent can load before touching the project.',
}
