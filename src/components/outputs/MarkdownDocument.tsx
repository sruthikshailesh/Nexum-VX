import {
  cloneElement,
  createContext,
  isValidElement,
  useContext,
  type ReactElement,
  type ReactNode,
} from 'react'
import ReactMarkdown from 'react-markdown'
import remarkGfm from 'remark-gfm'
import { RecordChip } from '@/components/nexum/RecordChip'
import { Badge, type BadgeVariant } from '@/components/ui/Badge'
import { evidenceStates } from '@/lib/evidence'
import { normaliseRef } from '@/lib/refs'
import { cn } from '@/lib/utils'
import type { EvidenceState } from '@/types/database'

const TOKEN_PATTERN =
  /\[(VERIFIED|PARTIAL|CONFLICTING|UNKNOWN)\]|\b(ARCH|DOC|MEETING|ISSUE|TASK|PR|COMMIT)[-_](\d+)\b/gi

const TOKEN_STATE: Record<string, EvidenceState> = {
  VERIFIED: 'verified',
  PARTIAL: 'partial',
  CONFLICTING: 'conflicting',
  UNKNOWN: 'unknown',
}

const STATE_VARIANT: Record<EvidenceState, BadgeVariant> = {
  verified: 'verified',
  partial: 'partial',
  conflicting: 'conflicting',
  unknown: 'unknown',
}

interface MarkdownDocumentProps {
  markdown: string
  onOpenRef?: (refId: string) => void
  knownRefs?: Set<string>
  className?: string
}

/** Splits plain rendered text into state badges and clickable record chips. */
function linkifyText(
  text: string,
  onOpenRef: ((refId: string) => void) | undefined,
  knownRefs: Set<string> | undefined,
): ReactNode[] {
  const parts: ReactNode[] = []
  const pattern = new RegExp(TOKEN_PATTERN.source, 'gi')
  let lastIndex = 0

  for (const match of text.matchAll(pattern)) {
    const index = match.index ?? 0

    if (index > lastIndex) {
      parts.push(text.slice(lastIndex, index))
    }

    const token = match[1]?.toUpperCase()

    if (token && TOKEN_STATE[token]) {
      const state = TOKEN_STATE[token]
      parts.push(
        <Badge
          key={`${token}-${index}`}
          variant={STATE_VARIANT[state]}
          className="mx-0.5 align-baseline text-[10px] uppercase tracking-wide"
        >
          {evidenceStates[state].label}
        </Badge>,
      )
    } else {
      const refId = normaliseRef(match[0])
      parts.push(
        <RecordChip
          key={`${refId}-${index}`}
          refId={refId}
          onOpen={onOpenRef}
          known={knownRefs ? knownRefs.has(refId) : true}
        />,
      )
    }

    lastIndex = index + match[0].length
  }

  if (lastIndex < text.length) {
    parts.push(text.slice(lastIndex))
  }

  return parts
}

/** Recurses through rendered markdown children, converting text nodes only. */
function linkifyNode(
  node: ReactNode,
  onOpenRef: ((refId: string) => void) | undefined,
  knownRefs: Set<string> | undefined,
): ReactNode {
  if (typeof node === 'string' || typeof node === 'number') {
    return linkifyText(String(node), onOpenRef, knownRefs)
  }

  if (Array.isArray(node)) {
    return node.map((child, index) => (
      <span key={index} className="contents">
        {linkifyNode(child, onOpenRef, knownRefs)}
      </span>
    ))
  }

  if (isValidElement(node)) {
    const props = node.props as { children?: ReactNode }

    if (!props.children) {
      return node
    }

    return cloneElement(
      node as ReactElement<{ children?: ReactNode }>,
      undefined,
      linkifyNode(props.children, onOpenRef, knownRefs),
    )
  }

  return node
}

function Linked({ children }: { children?: ReactNode }) {
  const context = useLinkContext()
  return <>{linkifyNode(children, context.onOpenRef, context.knownRefs)}</>
}

interface LinkContextValue {
  onOpenRef?: (refId: string) => void
  knownRefs?: Set<string>
}

const LinkContext = createContext<LinkContextValue>({})

function useLinkContext(): LinkContextValue {
  return useContext(LinkContext)
}

/**
 * Renders generated Markdown (no raw HTML) with GFM tables, scrollable tables,
 * excerpt blockquotes and inline record chips. Theme tokens only.
 */
export function MarkdownDocument({
  markdown,
  onOpenRef,
  knownRefs,
  className,
}: MarkdownDocumentProps) {
  return (
    <LinkContext.Provider value={{ onOpenRef, knownRefs }}>
      <div
        className={cn(
          'print-document space-y-4 text-sm leading-relaxed text-text',
          className,
        )}
      >
        <ReactMarkdown
          remarkPlugins={[remarkGfm]}
          components={{
            // The page owns the single h1; document headings shift down one level.
            h1: ({ children }) => (
              <h2 className="text-2xl font-semibold tracking-tight">
                <Linked>{children}</Linked>
              </h2>
            ),
            h2: ({ children }) => (
              <h3 className="mt-8 border-b border-border pb-2 text-lg font-semibold">
                <Linked>{children}</Linked>
              </h3>
            ),
            h3: ({ children }) => (
              <h4 className="mt-6 text-base font-semibold">
                <Linked>{children}</Linked>
              </h4>
            ),
            h4: ({ children }) => (
              <h5 className="font-semibold">
                <Linked>{children}</Linked>
              </h5>
            ),
            p: ({ children }) => <p className="leading-relaxed"><Linked>{children}</Linked></p>,
            ul: ({ children }) => <ul className="list-disc space-y-1.5 pl-5">{children}</ul>,
            ol: ({ children }) => <ol className="list-decimal space-y-1.5 pl-5">{children}</ol>,
            li: ({ children }) => <li className="pl-1"><Linked>{children}</Linked></li>,
            blockquote: ({ children }) => (
              <blockquote className="border-l-2 border-primary bg-surface-2 px-3 py-2 text-text-muted italic">
                <Linked>{children}</Linked>
              </blockquote>
            ),
            table: ({ children }) => (
              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full border-collapse text-left text-xs">{children}</table>
              </div>
            ),
            thead: ({ children }) => <thead className="bg-surface-2">{children}</thead>,
            th: ({ children }) => (
              <th className="whitespace-nowrap border-b border-border px-3 py-2 font-medium text-text">
                <Linked>{children}</Linked>
              </th>
            ),
            td: ({ children }) => (
              <td className="border-b border-border px-3 py-2 align-top text-muted last:border-b-0">
                <Linked>{children}</Linked>
              </td>
            ),
            a: ({ href, children }) => (
              <a
                href={href}
                target="_blank"
                rel="noreferrer noopener"
                className="text-primary underline decoration-primary-border underline-offset-2 hover:text-primary-hover"
              >
                {children}
              </a>
            ),
            code: ({ className: codeClassName, children }) => {
              if (codeClassName?.includes('language-')) {
                return <code className={codeClassName}>{children}</code>
              }

              return (
                <code className="rounded border border-border bg-surface-2 px-1 py-0.5 font-mono text-[11px] text-text">
                  <Linked>{children}</Linked>
                </code>
              )
            },
            pre: ({ children }) => (
              <pre className="overflow-x-auto rounded-lg border border-border bg-surface-2 p-3 font-mono text-xs text-text">
                {children}
              </pre>
            ),
            hr: () => <hr className="border-border" />,
          }}
        >
          {markdown}
        </ReactMarkdown>
      </div>
    </LinkContext.Provider>
  )
}
