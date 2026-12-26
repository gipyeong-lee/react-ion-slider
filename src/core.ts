import type { HandleName, SliderEntry, SliderOptions } from './types'

/** Validated numeric model. All value math happens here, free of React and the DOM. */
export interface Scale {
  double: boolean
  min: number
  max: number
  step: number
  /** Index of the last stop. Stop `i` is `min + i * step`, and the last one is always `max`. */
  last: number
  decimals: number
  values: readonly SliderEntry[] | null
  fromMin: number
  fromMax: number
  toMin: number
  toMax: number
  fromFixed: boolean
  toFixed: boolean
  minInterval: number
  maxInterval: number
  overLimit: boolean
}

export interface Range {
  from: number
  to: number
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value))

/** Options may come from untyped code, so numeric strings count and garbage falls back. */
export function toNumber(value: unknown, fallback: number): number {
  if (value === null || value === undefined || value === '') return fallback
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

function countDecimals(value: number): number {
  const [mantissa = '', exponent = '0'] = String(value).split('e')
  return Math.max(0, (mantissa.split('.')[1] ?? '').length - Number(exponent))
}

export function createScale(options: SliderOptions): Scale {
  const values = options.values?.length ? options.values : null
  const min = values ? 0 : toNumber(options.min, 10)
  const max = values ? values.length - 1 : Math.max(min, toNumber(options.max, Math.max(min, 100)))
  let step = values ? 1 : toNumber(options.step, 1)
  if (step <= 0) step = 1

  // (0.7 - 0) / 0.1 is 6.999…: a quotient this close to a whole number is that number,
  // otherwise float noise would add or drop a stop.
  const quotient = (max - min) / step
  const whole = Math.round(quotient)
  const last = Math.abs(quotient - whole) < 1e-9 * Math.max(1, whole) ? whole : Math.ceil(quotient)

  const limit = (value: unknown, fallback: number) => clamp(toNumber(value, fallback), min, max)
  return {
    double: options.type === 'double',
    min,
    max,
    step,
    last,
    decimals: Math.min(100, Math.max(countDecimals(min), countDecimals(step))),
    values,
    fromMin: limit(options.from_min, min),
    fromMax: limit(options.from_max, max),
    toMin: limit(options.to_min, min),
    toMax: limit(options.to_max, max),
    fromFixed: !!options.from_fixed,
    toFixed: !!options.to_fixed,
    minInterval: Math.max(0, toNumber(options.min_interval, 0)),
    // 0 means "no limit", as in ion.rangeSlider.
    maxInterval: Math.max(0, toNumber(options.max_interval, 0)) || Number.POSITIVE_INFINITY,
    overLimit: !!options.drag_over_limit,
  }
}

export function stopAt(scale: Scale, index: number): number {
  if (index <= 0) return scale.min
  if (index >= scale.last) return scale.max
  return Number((scale.min + index * scale.step).toFixed(scale.decimals))
}

export function nearestIndex(scale: Scale, value: number): number {
  const index = clamp(Math.round((value - scale.min) / scale.step), 0, scale.last)
  // The gap before `max` can be shorter than a step, so rounding alone may miss it.
  let best = index
  for (const candidate of [index - 1, index + 1]) {
    if (candidate < 0 || candidate > scale.last) continue
    if (Math.abs(stopAt(scale, candidate) - value) < Math.abs(stopAt(scale, best) - value)) {
      best = candidate
    }
  }
  return best
}

/** The stop nearest to `value` inside `[low, high]`, or `null` when no stop is in there. */
function stopWithin(scale: Scale, value: number, low: number, high: number): number | null {
  const slack = scale.step * 1e-9
  const isInside = (stop: number) => stop >= low - slack && stop <= high + slack
  const index = nearestIndex(scale, clamp(value, low, Math.max(low, high)))
  for (const candidate of [index, index + 1, index - 1]) {
    const stop = stopAt(scale, candidate)
    if (isInside(stop)) return stop
  }
  return null
}

/** Like `stopWithin`, but settles for the nearest stop when the limits hold none. */
const snapWithin = (scale: Scale, value: number, low: number, high: number) =>
  stopWithin(scale, value, low, high) ??
  stopAt(scale, nearestIndex(scale, clamp(value, low, Math.max(low, high))))

const isValidPair = (scale: Scale, { from, to }: Range) => {
  const slack = scale.step * 1e-9
  const width = to - from
  return width >= scale.minInterval - slack && width <= scale.maxInterval + slack
}

/** Bring any pair onto the scale and inside every limit. Idempotent. */
export function fitRange(scale: Scale, range: Range): Range {
  let from = snapWithin(scale, range.from, scale.fromMin, scale.fromMax)
  if (!scale.double) return { from, to: scale.max }
  let to = snapWithin(scale, range.to, scale.toMin, scale.toMax)

  // A handle's own limits outrank the interval limits.
  const fitTo = () => {
    const low = Math.max(scale.toMin, from + scale.minInterval)
    const high = Math.min(scale.toMax, from + scale.maxInterval)
    to = stopWithin(scale, to, low, high) ?? snapWithin(scale, clamp(to, low, high), scale.toMin, scale.toMax)
  }
  const fitFrom = () => {
    const low = Math.max(scale.fromMin, to - scale.maxInterval)
    const high = Math.min(scale.fromMax, to - scale.minInterval)
    from =
      stopWithin(scale, from, low, high) ??
      snapWithin(scale, clamp(from, low, high), scale.fromMin, scale.fromMax)
  }
  // Move the free handle first; the other only has to give way when that was not enough.
  const order = scale.toFixed && !scale.fromFixed ? [fitFrom, fitTo] : [fitTo, fitFrom]
  for (const adjust of order) if (!isValidPair(scale, { from, to })) adjust()
  // Contradictory limits can leave no valid pair. Never let the handles cross.
  return from <= to ? { from, to } : { from: to, to: from }
}

/** Where a handle may go right now, given the other handle. */
export function handleBounds(scale: Scale, range: Range, handle: HandleName): [number, number] {
  if (!scale.double) return [scale.fromMin, scale.fromMax]
  if (handle === 'from') {
    const pushes = scale.overLimit && !scale.toFixed
    return [
      Math.max(scale.fromMin, pushes ? scale.toMin - scale.maxInterval : range.to - scale.maxInterval),
      Math.min(scale.fromMax, (pushes ? scale.toMax : range.to) - scale.minInterval),
    ]
  }
  const pushes = scale.overLimit && !scale.fromFixed
  return [
    Math.max(scale.toMin, (pushes ? scale.fromMin : range.from) + scale.minInterval),
    Math.min(scale.toMax, pushes ? scale.fromMax + scale.maxInterval : range.from + scale.maxInterval),
  ]
}

export function moveHandle(scale: Scale, range: Range, handle: HandleName, target: number): Range {
  if (handle === 'from' ? scale.fromFixed : scale.toFixed) return range
  const [low, high] = handleBounds(scale, range, handle)
  const value = stopWithin(scale, target, low, high)
  if (value === null) return range
  if (!scale.double) return { from: value, to: scale.max }

  const next = handle === 'from' ? { from: value, to: range.to } : { from: range.from, to: value }
  if (isValidPair(scale, next)) return next
  if (!scale.overLimit) return range
  // The other handle follows by as little as the interval limits ask for.
  if (handle === 'from') {
    const to = stopWithin(
      scale,
      range.to,
      Math.max(scale.toMin, value + scale.minInterval),
      Math.min(scale.toMax, value + scale.maxInterval),
    )
    return to === null ? range : { from: value, to }
  }
  const from = stopWithin(
    scale,
    range.from,
    Math.max(scale.fromMin, value - scale.maxInterval),
    Math.min(scale.fromMax, value - scale.minInterval),
  )
  return from === null ? range : { from, to: value }
}

/** Shift both handles by `delta`, keeping the width and stopping when either meets a limit. */
export function moveInterval(scale: Scale, start: Range, delta: number): Range {
  if (scale.fromFixed || scale.toFixed) return start
  const width = start.to - start.from
  const low = Math.max(scale.fromMin, scale.toMin - width)
  const high = Math.min(scale.fromMax, scale.toMax - width)
  const from = stopWithin(scale, start.from + delta, low, high)
  if (from === null) return start
  const to = snapWithin(scale, from + width, scale.toMin, scale.toMax)
  const next = { from, to }
  return isValidPair(scale, next) ? next : start
}

/** Position of a value on the track, 0 to 1. */
export const toFraction = (scale: Scale, value: number) =>
  scale.max === scale.min ? 0 : (value - scale.min) / (scale.max - scale.min)

export interface GridTick {
  position: number
  /** `null` for the small unlabelled ticks. */
  value: number | null
}

const MAX_UNITS = 50

/** Labelled ticks always sit on a value the handle can reach. */
export function createGrid(scale: Scale, gridNum: unknown, snap: boolean): GridTick[] {
  if (scale.last === 0) return [{ position: 0, value: scale.min }]

  let units: number
  if (snap || scale.values) {
    units = scale.last
  } else {
    units = Math.round(toNumber(gridNum, 4))
    if (units < 1) units = 4
    units = Math.min(units, MAX_UNITS)
    // Prefer a nearby count that divides the steps evenly: 0–100 by 10 in 4 units would
    // need a label on 25, which the handle cannot reach, so it becomes 5 units.
    let best = 0
    const evenLast = stopAt(scale, scale.last - 1) + scale.step - scale.max < scale.step * 1e-6
    if (evenLast) {
      for (let n = Math.max(1, Math.ceil(units / 2)); n <= Math.min(units * 2, MAX_UNITS); n++) {
        if (scale.last % n === 0 && Math.abs(n - units) <= Math.abs(best - units)) best = n
      }
    }
    units = best || Math.min(units, scale.last)
  }
  units = Math.min(units, MAX_UNITS)

  const small = units > 28 ? 0 : units > 14 ? 1 : units > 7 ? 2 : units > 4 ? 3 : 4
  const ticks: GridTick[] = []
  let previous = 0
  for (let i = 0; i <= units; i++) {
    const value = stopAt(scale, Math.round((scale.last * i) / units))
    const position = toFraction(scale, value)
    if (i > 0) {
      for (let s = 1; s <= small; s++) {
        ticks.push({ position: previous + ((position - previous) * s) / (small + 1), value: null })
      }
    }
    ticks.push({ position, value })
    previous = position
  }
  return ticks
}
