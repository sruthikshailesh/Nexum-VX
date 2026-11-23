import type { RuleContext } from '../types.ts'
import type { EngineFinding } from '../types.ts'
import { CHANGE_VERBS, SENSITIVE_KEYWORDS, RATIONALE_MARKERS } from '../config.ts'
import { splitSentences, containsWord, matchStem } from '../text.ts'
import { T } from '../templates.ts'
import { cyrb53 } from '../hash.ts'
import { neighbours } from '../graph.ts'

function hasChangeVerb(text: string): boolean {
  const lower = text.toLowerCase()
  return CHANGE_VERBS.some((v) => {
    const idx = lower.indexOf(v)
    if (idx === -1) return false
    const before = idx === 0 ? ' ' : lower[idx - 1]
    const after = lower[idx + v.length] ?? ' '
    return !/[a-z]/.test(before) && !/[a-z]/.test(after)
  })
}

function sensitiveIn(text: string): string[] {
  const found: string[] = []
  for (const kw of SENSITIVE_KEYWORDS) {
    if (matchStem(text, kw) || containsWord(text, kw)) {
      // normalise multiword
      if (!found.includes(kw)) found.push(kw)
    }
  }
  return found
}

export function missingRationale(ctx: RuleContext): EngineFinding[] {
  const findings: EngineFinding[] = []
  const { records, byRef, graph } = ctx

  // change records: commit or pr with change verb + sensitive keyword
  const changeRecords = records.filter((r) => {
    if (r.type !== 'commit' && r.type !== 'pr') return false
    const text = `${r.title} ${r.body ?? ''}`
    if (!hasChangeVerb(text)) return false
    return sensitiveIn(text).length > 0
  })

  // group connected change records sharing a sensitive keyword
  // Build groups by connected component + shared keyword
  const groups: { records: typeof changeRecords; keywords: string[] }[] = []

  // For each sensitive keyword, cluster change records that contain it and are connected
  const allKeywords = new Set<string>()
  for (const r of changeRecords) {
    for (const k of sensitiveIn(`${r.title} ${r.body ?? ''}`)) allKeywords.add(k)
  }

  for (const kw of allKeywords) {
    const kwRecords = changeRecords.filter((r) => sensitiveIn(`${r.title} ${r.body ?? ''}`).includes(kw))
    // group by connected component
    const byComp = new Map<number, typeof kwRecords>()
    for (const r of kwRecords) {
      const comp = graph.componentOf.get(r.ref_id)
      if (comp === undefined) continue
      if (!byComp.has(comp)) byComp.set(comp, [])
      byComp.get(comp)!.push(r)
    }
    for (const [, recs] of byComp) {
      if (recs.length === 0) continue
      // merge into existing group if same records? create new
      groups.push({ records: recs, keywords: [kw] })
    }
  }

  // Merge groups that share records
  const merged: { records: typeof changeRecords; keywords: string[] }[] = []
  for (const g of groups) {
    const existing = merged.find((m) => m.records.some((r) => g.records.some((gr) => gr.ref_id === r.ref_id)))
    if (existing) {
      existing.records = [...new Set([...existing.records, ...g.records])]
      for (const k of g.keywords) if (!existing.keywords.includes(k)) existing.keywords.push(k)
    } else {
      merged.push({ records: [...g.records], keywords: [...g.keywords] })
    }
  }

  for (const group of merged) {
    const keywords = [...new Set(group.keywords)].sort()
    const kwStr = keywords.join(',')
    const changeRefs = group.records.map((r) => r.ref_id).sort()

    // rationale check: within 2 hops of any record in group, some sentence contains one of group's sensitive keywords AND a rationale marker
    
    const neighbourhood = new Set<string>(changeRefs)
    for (const ref of changeRefs) {
      for (const n of neighbours(graph.adjacency, ref, 2)) neighbourhood.add(n)
    }

    let rationaleFound = false
    for (const ref of neighbourhood) {
      const rec = byRef.get(ref)
      if (!rec) continue
      const sentences = splitSentences(`${rec.title} ${rec.body ?? ''}`)
      for (const s of sentences) {
        const hasKw = keywords.some((k) => containsWord(s, k) || matchStem(s, k))
        const hasMarker = RATIONALE_MARKERS.some((m) => s.toLowerCase().includes(m))
        if (hasKw && hasMarker) {
          rationaleFound = true
          break
        }
      }
      if (rationaleFound) break
    }

    if (rationaleFound) continue

    // neighbouring meetings/documents checked that are silent
    const silentRecs: string[] = []
    for (const ref of neighbourhood) {
      const rec = byRef.get(ref)
      if (!rec) continue
      if (rec.type !== 'meeting' && rec.type !== 'document') continue
      // check if any sentence mentions keyword
      const sentences = splitSentences(`${rec.title} ${rec.body ?? ''}`)
      const mentionsKw = sentences.some((s) => keywords.some((k) => containsWord(s, k) || matchStem(s, k)))
      if (mentionsKw) {
        // checked but has keyword; if no rationale marker, it's silent on rationale
        const hasRationale = sentences.some((s) =>
          keywords.some((k) => (containsWord(s, k) || matchStem(s, k)) && RATIONALE_MARKERS.some((m) => s.toLowerCase().includes(m))),
        )
        if (!hasRationale) silentRecs.push(ref)
      } else {
        // checked, no mention
        silentRecs.push(ref)
      }
    }

    // evidence: each change record (mentions, matching sentence excerpt)
    const ev: EngineFinding['evidence'] = []
    let pos = 0
    for (const rec of group.records.sort((a, b) => (a.ref_id < b.ref_id ? -1 : 1))) {
      const text = `${rec.title} ${rec.body ?? ''}`
      const sentences = splitSentences(text)
      const matching = sentences.find((s) => keywords.some((k) => containsWord(s, k) || matchStem(s, k))) ?? null
      ev.push({
        ref_id: rec.ref_id,
        label: rec.type === 'pr' ? 'OPEN CODE CHANGE' : 'CODE EVIDENCE',
        stance: 'mentions',
        excerpt: matching,
        position: pos++,
      })
    }
    for (const ref of silentRecs.sort()) {
      ev.push({
        ref_id: ref,
        label: byRef.get(ref)?.type === 'meeting' ? 'DISCUSSION' : 'DOCUMENT',
        stance: 'mentions',
        excerpt: null,
        position: pos++,
      })
    }

    // recommended action owners
    const owners = group.records
      .map((r) => r.owner)
      .filter((o): o is string => !!o)
    const authors = group.records.map((r) => (r.metadata as Record<string, unknown> | null)?.author).filter((a): a is string => typeof a === 'string')
    const ownerList = [...new Set([...owners, ...authors])]
    // Actually template expects "Ask {owner} and {author}." maybe. Use owners if available.
    const recAction =
      ownerList.length >= 2
        ? `Ask ${ownerList[0]} and ${ownerList[1]}.`
        : ownerList.length === 1
          ? `Ask ${ownerList[0]}.`
          : 'Ask the task owner and the developer who made the change.'

    const title = T.missingRationale.title(kwStr)
    const summary = T.missingRationale.summary
    const openQ = T.missingRationale.openQuestion(kwStr)

    const reasoning = [
      `Change records: ${changeRefs.join(', ')}.`,
      `Sensitive keywords: ${kwStr}.`,
      `Checked ${neighbourhood.size} records within 2 hops; no rationale found.`,
      ...silentRecs.map((r) => `${r} checked, no rationale found.`),
    ]

    const fingerprint = `missing_rationale|${changeRefs.join(',')}|${kwStr}`

    const hashInput = JSON.stringify({
      evidence: ev.map((e) => ({ ref_id: e.ref_id, stance: e.stance, excerpt: e.excerpt })),
      state: 'unknown',
      summary,
    })

    findings.push({
      rule_id: 'missing_rationale',
      type: 'missing_rationale',
      state: 'unknown',
      title,
      summary,
      recommended_action: recAction,
      subject: kwStr,
      fingerprint,
      evidence_hash: cyrb53(hashInput),
      reasoning,
      open_questions: [openQ],
      caveats: [],
      evidence: ev,
    })
  }

  // dedupe by fingerprint
  const unique = new Map<string, EngineFinding>()
  for (const f of findings) unique.set(f.fingerprint, f)
  return [...unique.values()]
}