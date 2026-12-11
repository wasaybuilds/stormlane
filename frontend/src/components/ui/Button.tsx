import type { ButtonHTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

type Variant = 'primary' | 'secondary' | 'ghost'

const VARIANTS: Record<Variant, string> = {
  primary: 'bg-ink text-white hover:bg-[#1c2538] active:bg-[#0a0f1a]',
  secondary:
    'border border-line bg-surface text-ink hover:border-line-strong hover:bg-subtle active:bg-line',
  ghost: 'text-ink-2 hover:bg-subtle hover:text-ink active:bg-line',
}

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant
  size?: 'sm' | 'md'
}

export function Button({ variant = 'secondary', size = 'md', className, ...props }: Props) {
  return (
    <button
      type="button"
      className={cn(
        'inline-flex items-center justify-center gap-1.5 rounded-lg font-medium whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-60',
        size === 'md'
          ? 'h-9 px-3.5 text-[13px] pointer-coarse:h-11'
          : 'h-7 px-2.5 text-xs pointer-coarse:h-10 pointer-coarse:px-3',
        VARIANTS[variant],
        className,
      )}
      {...props}
    />
  )
}
