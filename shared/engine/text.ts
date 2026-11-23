export function splitSentences(text: string): string[] {
  if (!text) return []
  const normalised = text.replace(/\r\n/g, '\n')
  // Split on sentence-ending punctuation or blank lines.
  const parts = normalised.split(/(?<=[.!?])\s+|\n+/)
  return parts.map((s) => s.trim()).filter((s) => s.length > 0)
}

export function excerptFor(text: string, subject: string): string | null {
  const sentences = splitSentences(text)
  const lower = subject.toLowerCase()
  for (const sentence of sentences) {
    if (containsWord(sentence, subject)) {
      return sentence
    }
  }
  // fallback: first sentence containing substring
  for (const sentence of sentences) {
    if (sentence.toLowerCase().includes(lower)) {
      return sentence
    }
  }
  return null
}

export function containsWord(text: string, word: string): boolean {
  if (!word) return false
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const regex = new RegExp(`\\b${escaped}\\b`, 'i')
  return regex.test(text)
}

export function tokenise(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9-]+/)
    .map((t) => t.trim())
    .filter((t) => t.length > 0)
}

export function matchStem(text: string, stem: string): boolean {
  // simple stem match: word boundary prefix
  const escaped = stem.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const regex = new RegExp(`\\b${escaped}[a-z]*\\b`, 'i')
  return regex.test(text)
}