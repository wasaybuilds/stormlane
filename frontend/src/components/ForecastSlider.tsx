import { useEffect, useState } from 'react'
import { formatTime } from '../lib/format'
import { METRICS, type Metric } from '../lib/heatmap'

const PLAY_STEP_MS = 450

interface Props {
  start: string
  hours: number
  hour: number
  onHourChange: (hour: number) => void
  metric: Metric
  onMetricChange: (metric: Metric) => void
  visible: boolean
  onVisibleChange: (visible: boolean) => void
}

export function ForecastSlider({
  start,
  hours,
  hour,
  onHourChange,
  metric,
  onMetricChange,
  visible,
  onVisibleChange,
}: Props) {
  const [playing, setPlaying] = useState(false)
  const lastHour = hours - 1

  useEffect(() => {
    if (!playing) return
    const timer = window.setInterval(
      () => onHourChange(hour >= lastHour ? 0 : hour + 1),
      PLAY_STEP_MS,
    )
    return () => window.clearInterval(timer)
  }, [playing, hour, lastHour, onHourChange])

  const time = new Date(new Date(start).getTime() + hour * 3_600_000)

  return (
    <section
      aria-label="Weather forecast heatmap"
      className="rounded-xl border border-slate-200 bg-white/95 p-3 shadow-lg backdrop-blur"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-semibold">
          <input
            type="checkbox"
            checked={visible}
            onChange={(event) => onVisibleChange(event.target.checked)}
            className="size-4 accent-accent"
          />
          Weather heatmap
        </label>

        <div
          role="radiogroup"
          aria-label="Heatmap shows"
          className="flex gap-0.5 rounded-lg bg-slate-100 p-0.5"
        >
          {METRICS.map(({ key, label }) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={metric === key}
              onClick={() => onMetricChange(key)}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors focus-visible:ring-2 focus-visible:ring-accent/40 focus-visible:outline-none ${
                metric === key ? 'bg-white text-ink shadow-sm' : 'text-slate-500 hover:text-ink'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <output htmlFor="forecast-hour" className="tabular ml-auto text-xs text-slate-600">
          <span className="font-bold text-ink">+{hour} h</span> · {formatTime(time)}
        </output>
      </div>

      <div className="mt-2.5 flex items-center gap-3">
        <button
          type="button"
          onClick={() => setPlaying((value) => !value)}
          aria-label={playing ? 'Pause forecast' : 'Play forecast'}
          className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-white transition-opacity hover:opacity-85 focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:outline-none"
        >
          <svg viewBox="0 0 16 16" className="size-3.5 fill-current" aria-hidden>
            {playing ? <path d="M3 2h4v12H3zM9 2h4v12H9z" /> : <path d="M4 2l10 6-10 6z" />}
          </svg>
        </button>
        <div className="flex-1">
          <input
            id="forecast-hour"
            type="range"
            min={0}
            max={lastHour}
            step={1}
            value={hour}
            onChange={(event) => onHourChange(Number(event.target.value))}
            aria-label="Hours after departure"
            aria-valuetext={`${hour} hours after departure, ${formatTime(time)}`}
            className="forecast-range block"
          />
          <div className="tabular mt-1 flex justify-between text-[10px] text-slate-400" aria-hidden>
            <span>Departure</span>
            <span>+12 h</span>
            <span>+24 h</span>
            <span>+36 h</span>
            <span>+48 h</span>
          </div>
        </div>
      </div>
    </section>
  )
}
