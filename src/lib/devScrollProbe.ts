/**
 * Development-only diagnostic for "the page does not scroll" reports.
 *
 * `window.__nexumScroll()` prints the scroll-lock state, the viewport overflow
 * computed for html and body, every element that can scroll right now, the
 * element under the viewport centre, and every fixed layer with its size and
 * pointer-events value. It is never included in a production build.
 */

import { getScrollLockState } from '@/lib/scrollLock'

export interface ScrollProbeReport {
  locks: ReturnType<typeof getScrollLockState>
  html: { overflowX: string; overflowY: string; position: string; inlineOverflow: string }
  body: { overflowX: string; overflowY: string; position: string; inlineOverflow: string; paddingRight: string }
  viewport: { width: number; height: number; scrollTop: number; scrollHeight: number }
  scrollables: Array<{
    selector: string
    overflowY: string
    scrollHeight: number
    clientHeight: number
  }>
  center: string
  fixed: Array<{
    selector: string
    width: number
    height: number
    pointerEvents: string
  }>
  verdict: string
}

function shortSelector(element: Element): string {
  const id = element.id ? `#${element.id}` : ''
  const tag = element.tagName.toLowerCase()
  const classes = Array.from(element.classList)
    .slice(0, 3)
    .map((name) => `.${name}`)
    .join('')
  return `${tag}${id}${classes}`
}

function describe(element: Element | null): string {
  if (!element) return 'none'
  const rect = element.getBoundingClientRect()
  return `${shortSelector(element)} ${Math.round(rect.width)}x${Math.round(rect.height)}`
}

function collectScrollables(): ScrollProbeReport['scrollables'] {
  const found: ScrollProbeReport['scrollables'] = []
  for (const element of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
    const style = window.getComputedStyle(element)
    if (style.overflowY !== 'auto' && style.overflowY !== 'scroll') continue
    if (element.scrollHeight <= element.clientHeight + 1) continue
    found.push({
      selector: shortSelector(element),
      overflowY: style.overflowY,
      scrollHeight: element.scrollHeight,
      clientHeight: element.clientHeight,
    })
  }
  return found
}

function collectFixed(): ScrollProbeReport['fixed'] {
  const found: ScrollProbeReport['fixed'] = []
  for (const element of Array.from(document.querySelectorAll<HTMLElement>('*'))) {
    const style = window.getComputedStyle(element)
    if (style.position !== 'fixed') continue
    const rect = element.getBoundingClientRect()
    found.push({
      selector: shortSelector(element),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
      pointerEvents: style.pointerEvents,
    })
  }
  return found
}

export function readScrollReport(): ScrollProbeReport {
  const html = document.documentElement
  const body = document.body
  const htmlStyle = window.getComputedStyle(html)
  const bodyStyle = window.getComputedStyle(body)
  const locks = getScrollLockState()
  const center = describe(document.elementFromPoint(window.innerWidth / 2, window.innerHeight / 2))

  let verdict = 'The document can scroll.'
  if (htmlStyle.overflowY === 'hidden' || bodyStyle.overflowY === 'hidden') {
    verdict = `The viewport is locked (overflow: hidden); locks held: ${locks.count}.`
  } else if (html.scrollHeight <= window.innerHeight) {
    verdict = 'Nothing is hidden: this page is shorter than the viewport.'
  }

  return {
    locks,
    html: {
      overflowX: htmlStyle.overflowX,
      overflowY: htmlStyle.overflowY,
      position: htmlStyle.position,
      inlineOverflow: html.style.overflow,
    },
    body: {
      overflowX: bodyStyle.overflowX,
      overflowY: bodyStyle.overflowY,
      position: bodyStyle.position,
      inlineOverflow: body.style.overflow,
      paddingRight: bodyStyle.paddingRight,
    },
    viewport: {
      width: window.innerWidth,
      height: window.innerHeight,
      scrollTop: window.scrollY,
      scrollHeight: html.scrollHeight,
    },
    scrollables: collectScrollables(),
    center,
    fixed: collectFixed(),
    verdict,
  }
}

declare global {
  interface Window {
    __nexumScroll?: () => ScrollProbeReport
  }
}

export function installScrollProbe(): void {
  if (!import.meta.env.DEV) return
  window.__nexumScroll = () => {
    const report = readScrollReport()
    console.group('[nexum] scroll probe')
    console.log(report.verdict)
    console.log('locks', report.locks)
    console.log('html', report.html)
    console.log('body', report.body)
    console.log('viewport', report.viewport)
    console.table(report.scrollables)
    console.log('center', report.center)
    console.table(report.fixed)
    console.groupEnd()
    return report
  }
}
