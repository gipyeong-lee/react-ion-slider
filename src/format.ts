import type { Range, Scale } from './core'
import { toFraction } from './core'
import type { SliderOptions, SliderResult } from './types'

type Formatter = 'prettify' | 'prettify_grid' | 'prettify_min_max'

/** Groups the integer digits only: 1234.5678 → "1 234.5678". */
export function groupThousands(value: number, separator: string): string {
  return String(value).replace(/^(-?)(\d+)/, (_, sign: string, digits: string) => {
    return sign + digits.replace(/\B(?=(\d{3})+$)/g, () => separator)
  })
}

export function pretty(
  options: SliderOptions,
  scale: Scale,
  value: number,
  formatter: Formatter = 'prettify',
): string {
  const entry = scale.values ? scale.values[value] : value
  if (typeof entry !== 'number') return String(entry ?? '')
  if (options.prettify_enabled === false) return String(entry)
  const custom = (scale.values ? null : options[formatter]) ?? options.prettify
  return custom ? String(custom(entry)) : groupThousands(entry, options.prettify_separator ?? ' ')
}

/** Adds the prefix/postfix options around an already formatted value. */
export function decorate(options: SliderOptions, scale: Scale, text: string, value: number): string {
  const { prefix = '', postfix = '', min_prefix = '', max_prefix = '', max_postfix = '' } = options
  const isMax = value === scale.max
  const lead = value === scale.min && min_prefix ? min_prefix : isMax ? max_prefix : ''
  const gap = isMax && max_postfix && postfix && !/^\s/.test(postfix) ? ' ' : ''
  return lead + prefix + text + (isMax ? max_postfix : '') + gap + postfix
}

export interface LabelTexts {
  min: string
  max: string
  from: string
  to: string
  /** Shown instead of from/to when those two would overlap. */
  merged: string
}

export function createLabels(options: SliderOptions, scale: Scale, range: Range): LabelTexts {
  const plain = (value: number) => pretty(options, scale, value)
  const full = (value: number) => decorate(options, scale, plain(value), value)
  const edge = (value: number) =>
    decorate(options, scale, pretty(options, scale, value, 'prettify_min_max'), value)
  const separator = options.values_separator ?? ' — '

  const from = full(range.from)
  const to = scale.double ? full(range.to) : ''
  let merged = from
  if (scale.double && range.from !== range.to) {
    merged =
      options.decorate_both === false
        ? decorate(options, scale, plain(range.from) + separator + plain(range.to), range.to)
        : from + separator + to
  }
  return { min: edge(scale.min), max: edge(scale.max), from, to, merged }
}

export function createResult(
  options: SliderOptions,
  scale: Scale,
  range: Range,
  elements: Pick<SliderResult, 'input' | 'slider'>,
): SliderResult {
  const percent = (value: number) => Number((toFraction(scale, value) * 100).toFixed(10))
  const limit = (value: number | undefined) => value ?? null
  const entry = (value: number) => scale.values?.[value] ?? null
  return {
    ...elements,
    min: scale.min,
    max: scale.max,
    from: range.from,
    from_percent: percent(range.from),
    from_value: entry(range.from),
    from_min: limit(options.from_min),
    from_max: limit(options.from_max),
    to: range.to,
    to_percent: percent(range.to),
    to_value: entry(range.to),
    to_min: limit(options.to_min),
    to_max: limit(options.to_max),
    min_pretty: pretty(options, scale, scale.min, 'prettify_min_max'),
    max_pretty: pretty(options, scale, scale.max, 'prettify_min_max'),
    from_pretty: pretty(options, scale, range.from),
    to_pretty: pretty(options, scale, range.to),
  }
}

export function inputValue(options: SliderOptions, scale: Scale, range: Range): string {
  const entry = (value: number) => String(scale.values ? scale.values[value] : value)
  if (!scale.double) return entry(range.from)
  return entry(range.from) + (options.input_values_separator ?? ';') + entry(range.to)
}
