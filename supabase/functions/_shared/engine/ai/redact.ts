const PATTERNS: RegExp[] = [
  /sk-[A-Za-z0-9_-]{10,}/g,
  /eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g,
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g,
  /\bpassword\s*=\s*\S+/gi,
  /\bapi[_-]?key\s*[:=]\s*\S+/gi,
  /\b[A-Fa-f0-9]{32,}\b/g,
  /\b[A-Za-z0-9+/]{40,}={0,2}\b/g,
]

export function redactSecrets(text: string): { text: string; count: number } {
  let count = 0
  let out = text
  for (const re of PATTERNS) {
    out = out.replace(re, () => {
      count++
      return '[REDACTED]'
    })
  }
  return { text: out, count }
}