import {
  createColumnHelper,
  flexRender,
  getCoreRowModel,
  getSortedRowModel,
  useReactTable,
  type SortingState,
} from '@tanstack/react-table'
import { ArrowDown, ArrowUp, ChevronsUpDown } from 'lucide-react'
import { memo, useEffect, useRef, useState } from 'react'
import type { Checkpoint } from '../api/types'
import { cn } from '../lib/cn'
import { formatRate, formatTime } from '../lib/format'
import { RiskBadge } from './RiskBadge'

const column = createColumnHelper<Checkpoint>()

const COLUMNS = [
  column.accessor('distance_mi', {
    header: 'Mile',
    cell: (info) => <span className="font-medium">{Math.round(info.getValue())}</span>,
  }),
  column.accessor('eta', {
    header: 'ETA',
    enableSorting: false,
    cell: (info) => <span className="text-ink-2">{formatTime(info.getValue())}</span>,
  }),
  column.accessor('wind_mph', {
    header: 'Wind',
    sortDescFirst: true,
    cell: (info) => Math.round(info.getValue()),
  }),
  column.accessor('rain_in_hr', {
    header: 'Rain',
    sortDescFirst: true,
    cell: (info) => <span className="text-ink-2">{formatRate(info.getValue())}</span>,
  }),
  column.accessor('snow_in_hr', {
    header: 'Snow',
    sortDescFirst: true,
    cell: (info) => <span className="text-ink-2">{formatRate(info.getValue())}</span>,
  }),
  column.accessor('level', {
    header: 'Risk',
    sortDescFirst: true,
    cell: (info) => <RiskBadge level={info.getValue()} />,
  }),
]

/** Presentation per column: width, alignment and the unit shown under the heading. */
const LAYOUT: Record<string, { width?: number; numeric?: boolean; unit?: string }> = {
  distance_mi: { width: 46 },
  eta: {},
  wind_mph: { width: 50, numeric: true, unit: 'mph' },
  rain_in_hr: { width: 50, numeric: true, unit: 'in/hr' },
  snow_in_hr: { width: 52, numeric: true, unit: 'in/hr' },
  level: { width: 90 },
}

interface Props {
  checkpoints: Checkpoint[]
  selected: number | null
  onSelect: (index: number) => void
}

export const CheckpointTable = memo(function CheckpointTable({
  checkpoints,
  selected,
  onSelect,
}: Props) {
  const [sorting, setSorting] = useState<SortingState>([])
  const selectedRow = useRef<HTMLTableRowElement>(null)
  const table = useReactTable({
    data: checkpoints,
    columns: COLUMNS,
    state: { sorting },
    onSortingChange: setSorting,
    getCoreRowModel: getCoreRowModel(),
    getSortedRowModel: getSortedRowModel(),
  })

  useEffect(() => {
    selectedRow.current?.scrollIntoView({ block: 'nearest' })
  }, [selected])

  return (
    <table className="tabular w-full table-fixed border-separate border-spacing-0 text-left text-xs">
      <colgroup>
        {table.getAllLeafColumns().map((col) => (
          <col key={col.id} style={{ width: LAYOUT[col.id]?.width }} />
        ))}
      </colgroup>
      <thead className="sticky top-0 z-10 bg-surface">
        <tr>
          {table.getFlatHeaders().map((header) => {
            const layout = LAYOUT[header.id] ?? {}
            const sorted = header.column.getIsSorted()
            const Icon = sorted === 'asc' ? ArrowUp : sorted === 'desc' ? ArrowDown : ChevronsUpDown
            const label = flexRender(header.column.columnDef.header, header.getContext())
            return (
              <th
                key={header.id}
                scope="col"
                aria-sort={
                  sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined
                }
                className={cn(
                  'border-b border-line px-2 pt-1.5 pb-1 align-top font-medium',
                  layout.numeric && 'text-right',
                )}
              >
                {header.column.getCanSort() ? (
                  <button
                    type="button"
                    onClick={header.column.getToggleSortingHandler()}
                    className={cn(
                      'inline-flex items-center gap-0.5 rounded transition-colors duration-150 hover:text-ink pointer-coarse:min-h-10',
                      sorted ? 'text-ink' : 'text-ink-3',
                    )}
                  >
                    {label}
                    <Icon className={cn('size-3', !sorted && 'opacity-50')} aria-hidden />
                  </button>
                ) : (
                  <span className="inline-flex items-center text-ink-3 pointer-coarse:min-h-10">
                    {label}
                  </span>
                )}
                <span className="block text-[10px] leading-tight font-normal text-ink-3">
                  {layout.unit ?? '\u00a0'}
                </span>
              </th>
            )
          })}
        </tr>
      </thead>
      <tbody>
        {table.getRowModel().rows.map((row) => {
          const checkpoint = row.original
          const isSelected = checkpoint.index === selected
          return (
            <tr
              key={row.id}
              ref={isSelected ? selectedRow : undefined}
              tabIndex={0}
              aria-selected={isSelected}
              onClick={() => onSelect(checkpoint.index)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' || event.key === ' ') {
                  event.preventDefault()
                  onSelect(checkpoint.index)
                }
              }}
              className={cn(
                'cursor-pointer transition-colors duration-100',
                isSelected ? 'bg-accent-soft' : 'hover:bg-subtle',
              )}
            >
              {row.getVisibleCells().map((cell) => (
                <td
                  key={cell.id}
                  className={cn(
                    'h-8 border-b border-line/70 px-2 whitespace-nowrap pointer-coarse:h-10',
                    LAYOUT[cell.column.id]?.numeric && 'text-right',
                  )}
                >
                  {flexRender(cell.column.columnDef.cell, cell.getContext())}
                </td>
              ))}
            </tr>
          )
        })}
      </tbody>
    </table>
  )
})
