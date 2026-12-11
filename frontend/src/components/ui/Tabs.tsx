import { Tabs as RadixTabs } from 'radix-ui'
import type { ComponentProps } from 'react'
import { cn } from '../../lib/cn'

export const Tabs = RadixTabs.Root

export function TabsList({ className, ...props }: ComponentProps<typeof RadixTabs.List>) {
  return <RadixTabs.List className={cn('flex gap-4 border-b border-line', className)} {...props} />
}

export function TabsTrigger({ className, ...props }: ComponentProps<typeof RadixTabs.Trigger>) {
  return (
    <RadixTabs.Trigger
      className={cn(
        '-mb-px h-9 border-b-2 border-transparent text-[13px] font-medium text-ink-3 transition-colors duration-150 hover:text-ink data-[state=active]:border-ink data-[state=active]:text-ink pointer-coarse:h-11',
        className,
      )}
      {...props}
    />
  )
}

export const TabsContent = RadixTabs.Content
