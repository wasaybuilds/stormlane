import { useQuery } from '@tanstack/react-query'
import { LoaderCircle, type LucideIcon } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import { searchPlaces } from '../api/client'
import type { Place } from '../api/types'
import { useDebouncedValue } from '../hooks/useDebouncedValue'
import { cn } from '../lib/cn'

const MIN_QUERY_LENGTH = 3
const DEBOUNCE_MS = 300

interface Props {
  label: string
  placeholder: string
  icon: LucideIcon
  value: Place | null
  onChange: (place: Place | null) => void
}

/** Text box with place suggestions, following the ARIA combobox pattern. */
export function PlaceInput({ label, placeholder, icon: Icon, value, onChange }: Props) {
  const id = useId()
  const listId = `${id}-list`
  const [text, setText] = useState(value?.label ?? '')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)

  const query = useDebouncedValue(text.trim(), DEBOUNCE_MS)
  const searching = query.length >= MIN_QUERY_LENGTH && query !== value?.label
  const {
    data: places = [],
    isFetching,
    isError,
  } = useQuery({
    queryKey: ['places', query],
    queryFn: ({ signal }) => searchPlaces(query, signal),
    enabled: searching,
    staleTime: 5 * 60_000,
  })
  const showList = open && searching

  function choose(place: Place) {
    onChange(place)
    setText(place.label)
    setOpen(false)
  }

  function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Escape') {
      setOpen(false)
      return
    }
    if (!showList || places.length === 0) return
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setActive((i) => (i + 1) % places.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((i) => (i - 1 + places.length) % places.length)
    } else if (event.key === 'Enter') {
      event.preventDefault()
      choose(places[Math.min(active, places.length - 1)])
    }
  }

  return (
    <div className="relative">
      <label htmlFor={id} className="mb-1.5 block text-xs font-medium text-ink-2">
        {label}
      </label>
      <div className="relative">
        <Icon
          className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-ink-3"
          aria-hidden
        />
        <input
          id={id}
          type="text"
          role="combobox"
          aria-expanded={showList}
          aria-controls={listId}
          aria-autocomplete="list"
          aria-activedescendant={showList && places[active] ? `${id}-option-${active}` : undefined}
          autoComplete="off"
          placeholder={placeholder}
          value={text}
          onChange={(event) => {
            setText(event.target.value)
            setOpen(true)
            setActive(0)
            if (value) onChange(null)
          }}
          onFocus={() => setOpen(true)}
          onBlur={() => setOpen(false)}
          onKeyDown={handleKeyDown}
          className="h-9 w-full rounded-lg border border-line bg-surface pr-8 pl-8.5 text-[13px] transition-[border-color,box-shadow] duration-150 outline-none placeholder:text-ink-3 hover:border-line-strong focus:border-accent focus:shadow-[0_0_0_3px_var(--color-accent-soft)]"
        />
        {isFetching && (
          <LoaderCircle
            className="absolute top-1/2 right-2.5 size-4 -translate-y-1/2 animate-spin text-ink-3"
            aria-hidden
          />
        )}
      </div>
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-30 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-line bg-surface p-1 shadow-float"
        >
          {places.map((place, i) => (
            <li
              key={`${place.lat},${place.lon}`}
              id={`${id}-option-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown fires before the input's blur, so the choice registers.
              onMouseDown={(event) => {
                event.preventDefault()
                choose(place)
              }}
              onMouseEnter={() => setActive(i)}
              className={cn('cursor-pointer rounded-md px-2.5 py-1.5', i === active && 'bg-subtle')}
            >
              {place.label}
            </li>
          ))}
          {places.length === 0 && (
            <li className="px-2.5 py-1.5 text-ink-3">
              {isError
                ? 'Search failed. Check your connection and try again.'
                : isFetching
                  ? 'Searching…'
                  : 'No places match that search'}
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
