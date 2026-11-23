/**
 * Line-art empty-state illustrations. Strokes use currentColor; the single
 * gold node is the one accent allowed in an illustration. No hex values.
 */

import type { ReactNode } from 'react'

export type IllustrationName =
  | 'projects'
  | 'records'
  | 'findings'
  | 'clean'
  | 'claims'
  | 'outputs'
  | 'repositories'
  | 'search'
  | 'notFound'

const strokeProps = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.25,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const

function Frame({ children }: { children: ReactNode }) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 96 72"
      className="h-16 w-20"
      role="presentation"
      {...strokeProps}
    >
      {children}
    </svg>
  )
}

function GoldNode({ cx, cy, r = 2.4 }: { cx: number; cy: number; r?: number }) {
  return (
    <circle
      cx={cx}
      cy={cy}
      r={r}
      className="text-gold"
      fill="currentColor"
      stroke="none"
    />
  )
}

export function Illustration({ name }: { name: IllustrationName }) {
  switch (name) {
    case 'projects':
      return (
        <Frame>
          <path d="M18 24h22l6 7h32v25H18z" opacity="0.85" />
          <path d="M18 31h60" />
          <path d="M30 43h18M30 49h12" opacity="0.6" />
          <GoldNode cx={66} cy={46} />
        </Frame>
      )
    case 'records':
      return (
        <Frame>
          <path d="M30 14h28l10 10v34H30z" />
          <path d="M58 14v10h10" />
          <path d="M38 34h22M38 41h22M38 48h14" opacity="0.6" />
          <GoldNode cx={72} cy={22} />
        </Frame>
      )
    case 'findings':
      return (
        <Frame>
          <circle cx={44} cy={34} r={16} />
          <path d="M55 45l12 12" />
          <path d="M37 34h14" opacity="0.7" />
          <GoldNode cx={44} cy={55} />
        </Frame>
      )
    case 'clean':
      return (
        <Frame>
          <path d="M26 36l11 11 24-25" />
          <path d="M68 22a22 22 0 1 1-40 0" opacity="0"/>
          <GoldNode cx={70} cy={20} />
        </Frame>
      )
    case 'claims':
      return (
        <Frame>
          <path d="M22 24h34v22H36l-9 8v-8h-5z" />
          <path d="M30 32h18M30 38h12" opacity="0.6" />
          <GoldNode cx={64} cy={46} />
        </Frame>
      )
    case 'outputs':
      return (
        <Frame>
          <path d="M28 16h30l12 12v28H28z" />
          <path d="M58 16v12h12" />
          <path d="M36 38h20M36 45h12" opacity="0.6" />
          <GoldNode cx={72} cy={50} />
        </Frame>
      )
    case 'repositories':
      return (
        <Frame>
          <circle cx={32} cy={22} r={5} />
          <circle cx={32} cy={48} r={5} />
          <circle cx={64} cy={34} r={5} />
          <path d="M32 27v16" />
          <path d="M37 22h17a6 6 0 0 1 6 6v1" opacity="0.7" />
          <path d="M37 48h17a6 6 0 0 0 6-6v-3" opacity="0.7" />
          <GoldNode cx={64} cy={34} r={2} />
        </Frame>
      )
    case 'search':
      return (
        <Frame>
          <circle cx={42} cy={32} r={14} />
          <path d="M52 42l12 12" />
          <path d="M34 32h16" opacity="0.5" />
          <GoldNode cx={42} cy={32} r={2} />
        </Frame>
      )
    case 'notFound':
      return (
        <Frame>
          <path d="M24 18h30l10 10v16" opacity="0.7" />
          <path d="M54 18v10h10" opacity="0.7" />
          <circle cx={52} cy={44} r={13} />
          <path d="M52 38v7" />
          <GoldNode cx={52} cy={50} r={1.6} />
        </Frame>
      )
  }
}
