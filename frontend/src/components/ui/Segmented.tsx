import { ToggleGroup } from 'radix-ui'
import { cn } from '../../lib/cn'

interface Props<T extends string> {
  label: string
  value: T
  onChange: (value: T) => void
  options: readonly { value: T; label: string }[]
  className?: string
  size?: 'sm' | 'md'
}

/** A single-choice segmented control (Radix ToggleGroup, arrow-key navigable). */
export function Segmented<T extends string>({
  label,
  value,
  onChange,
  options,
  className,
  size = 'md',
}: Props<T>) {
  return (
    <ToggleGroup.Root
      type="single"
      aria-label={label}
      value={value}
      // Radix sends '' when the active item is pressed again; keep the choice.
      onValueChange={(next) => next && onChange(next as T)}
      className={cn('inline-flex rounded-lg bg-subtle p-0.5', className)}
    >
      {options.map((option) => (
        <ToggleGroup.Item
          key={option.value}
          value={option.value}
          className={cn(
            'flex-1 rounded-md font-medium text-ink-3 transition-colors duration-150 hover:text-ink data-[state=on]:bg-surface data-[state=on]:text-ink data-[state=on]:shadow-[0_0_0_1px_var(--color-line),0_1px_2px_rgb(14_21_36/0.08)]',
            size === 'md'
              ? 'h-8 px-3 text-[13px] pointer-coarse:h-10'
              : 'h-6.5 px-2.5 text-xs pointer-coarse:h-10 pointer-coarse:px-3',
          )}
        >
          {option.label}
        </ToggleGroup.Item>
      ))}
    </ToggleGroup.Root>
  )
}
