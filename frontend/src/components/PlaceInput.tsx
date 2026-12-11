import { useQuery } from '@tanstack/react-query'
import { useId, useState, type KeyboardEvent } from 'react'
import { searchPlaces } from '../api/client'
import type { Place } from '../api/types'
import { useDebouncedValue } from '../hooks/useDebouncedValue'

const MIN_QUERY_LENGTH = 3
const DEBOUNCE_MS = 300

interface Props {
  label: string
  placeholder: string
  value: Place | null
  onChange: (place: Place | null) => void
}

/** Text box with place suggestions, following the ARIA combobox pattern. */
export function PlaceInput({ label, placeholder, value, onChange }: Props) {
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
      <label htmlFor={id} className="mb-1 block text-xs font-semibold text-slate-600">
        {label}
      </label>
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
        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none transition-colors placeholder:text-slate-400 focus:border-accent focus:ring-2 focus:ring-accent/20"
      />
      {showList && (
        <ul
          id={listId}
          role="listbox"
          className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-slate-200 bg-white py-1 text-sm shadow-lg"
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
              className={`cursor-pointer px-3 py-2 ${i === active ? 'bg-accent/10' : ''}`}
            >
              {place.label}
            </li>
          ))}
          {places.length === 0 && (
            <li className="px-3 py-2 text-slate-500">
              {isError
                ? 'Search failed. Try again.'
                : isFetching
                  ? 'Searching…'
                  : 'No places found'}
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
