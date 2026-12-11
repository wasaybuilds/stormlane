const timeFormat = new Intl.DateTimeFormat(undefined, {
  weekday: 'short',
  hour: 'numeric',
  minute: '2-digit',
})
const milesFormat = new Intl.NumberFormat(undefined, { maximumFractionDigits: 0 })

/** "Sat 3:05 PM" in the viewer's time zone. */
export function formatTime(iso: string | Date): string {
  return timeFormat.format(typeof iso === 'string' ? new Date(iso) : iso)
}

/** 63932 -> "17 h 46 min" */
export function formatDuration(seconds: number): string {
  const totalMinutes = Math.round(seconds / 60)
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  if (hours === 0) return `${minutes} min`
  return minutes === 0 ? `${hours} h` : `${hours} h ${minutes} min`
}

export function formatMiles(miles: number): string {
  return `${milesFormat.format(miles)} mi`
}

/** Rates under 0.01 in/hr read as a dash, not "0.00". */
export function formatRate(inchesPerHour: number): string {
  return inchesPerHour < 0.005 ? '–' : inchesPerHour.toFixed(2)
}

/** Value for <input type="datetime-local"> in local time. */
export function toLocalInputValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}`
  )
}
