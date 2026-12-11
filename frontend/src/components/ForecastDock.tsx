import { Pause, Play } from 'lucide-react'
import { Slider, Switch } from 'radix-ui'
import { useEffect, useState } from 'react'
import { formatTime } from '../lib/format'
import { METRICS, type Metric } from '../lib/heatmap'
import { Segmented } from './ui/Segmented'

const PLAY_STEP_MS = 450
const METRIC_OPTIONS = METRICS.map(({ key, label }) => ({ value: key, label }))
const TICKS = ['+0 h', '+12 h', '+24 h', '+36 h', '+48 h']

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

/** Controls for the corridor heatmap: on/off, what it shows, and the forecast hour. */
export function ForecastDock({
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
      className="rounded-xl border border-line bg-surface p-3 shadow-float max-md:p-2.5"
    >
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 max-md:gap-x-2">
        <label className="flex cursor-pointer items-center gap-2 text-xs font-medium">
          <Switch.Root
            checked={visible}
            onCheckedChange={onVisibleChange}
            className="relative h-4.5 w-8 rounded-full bg-line-strong transition-colors duration-150 data-[state=checked]:bg-accent"
          >
            <Switch.Thumb className="block size-3.5 translate-x-0.5 rounded-full bg-white shadow-sm transition-transform duration-150 data-[state=checked]:translate-x-4" />
          </Switch.Root>
          {/* The switch sits beside the metric picker; on phones that is label enough. */}
          <span className="max-md:sr-only">Forecast heatmap</span>
        </label>

        <Segmented
          label="Heatmap shows"
          size="sm"
          value={metric}
          onChange={onMetricChange}
          options={METRIC_OPTIONS}
        />

        <output className="tabular ml-auto text-xs text-ink-2 max-md:text-right max-md:leading-tight">
          <span className="font-semibold text-ink max-md:block">+{hour} h</span>
          <span className="mx-1.5 text-line-strong max-md:hidden">|</span>
          {formatTime(time)}
        </output>
      </div>

      <div className="mt-3 flex items-start gap-3 max-md:mt-2 max-md:items-center">
        <button
          type="button"
          onClick={() => setPlaying((value) => !value)}
          aria-label={playing ? 'Pause forecast' : 'Play forecast'}
          className="grid size-7 shrink-0 place-items-center rounded-full bg-ink pointer-coarse:size-10 text-white transition-colors duration-150 hover:bg-[#1c2538]"
        >
          {playing ? (
            <Pause className="size-3 fill-current" aria-hidden />
          ) : (
            <Play className="size-3 translate-x-px fill-current" aria-hidden />
          )}
        </button>
        <div className="min-w-0 flex-1 md:pt-1">
          <Slider.Root
            min={0}
            max={lastHour}
            step={1}
            value={[hour]}
            onValueChange={([value]) => onHourChange(value)}
            className="relative flex h-5 touch-none items-center select-none"
          >
            <Slider.Track className="relative h-1 grow rounded-full bg-line">
              <Slider.Range className="absolute h-full rounded-full bg-accent" />
            </Slider.Track>
            <Slider.Thumb
              aria-label="Hours after departure"
              aria-valuetext={`${hour} hours after departure, ${formatTime(time)}`}
              className="block size-4 rounded-full border-2 border-accent bg-white shadow-[0_1px_3px_rgb(14_21_36/0.25)] transition-transform duration-150 hover:scale-110 active:scale-95"
            />
          </Slider.Root>
          <div
            className="tabular mt-0.5 flex justify-between text-[10px] text-ink-3 max-md:hidden"
            aria-hidden
          >
            {TICKS.map((tick) => (
              <span key={tick}>{tick}</span>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
