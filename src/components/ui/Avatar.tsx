import { cn } from '@/lib/utils'

export type AvatarSize = 'sm' | 'md' | 'lg'

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: 'h-6 w-6 text-[10px]',
  md: 'h-8 w-8 text-xs',
  lg: 'h-10 w-10 text-sm',
}

interface AvatarProps {
  name: string
  handle?: string | null
  src?: string | null
  size?: AvatarSize
  className?: string
}

function hashHandle(value: string): number {
  let hash = 0
  for (let index = 0; index < value.length; index += 1) {
    hash = (hash * 31 + value.charCodeAt(index)) % 360
  }
  return hash
}

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean)
  if (parts.length === 0) return '?'
  if (parts.length === 1) return parts[0].charAt(0).toUpperCase()
  return `${parts[0].charAt(0)}${parts[parts.length - 1].charAt(0)}`.toUpperCase()
}

export function Avatar({ name, handle, src, size = 'md', className }: AvatarProps) {
  const seed = (handle ?? name).trim().toLowerCase()
  const hue = hashHandle(seed)

  if (src) {
    return (
      <img
        src={src}
        alt=""
        className={cn('shrink-0 rounded-full object-cover', SIZE_CLASSES[size], className)}
      />
    )
  }

  return (
    <span
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-text',
        SIZE_CLASSES[size],
        className,
      )}
      style={{
        backgroundImage: `linear-gradient(135deg, hsl(${hue} 30% 42%), hsl(${(hue + 40) % 360} 34% 26%))`,
      }}
    >
      {initials(name)}
    </span>
  )
}
