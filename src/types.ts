import type { CSSProperties, ReactNode } from 'react'

export type SliderType = 'single' | 'double'
export type HandleName = 'from' | 'to'
/** A built-in skin, or any name you ship `.irs--<name>` CSS for. */
export type Skin = 'flat' | 'big' | 'modern' | 'round' | 'sharp' | 'square' | (string & {})
export type SliderEntry = string | number

/** The object every `on*` callback receives. A fresh object per call, safe to keep. */
export interface SliderResult {
  input: HTMLInputElement | null
  slider: HTMLElement | null
  min: number
  max: number
  /** Value of the from handle. With `values`, the index of the selected entry. */
  from: number
  from_percent: number
  /** The selected entry when `values` is used, otherwise `null`. */
  from_value: SliderEntry | null
  from_min: number | null
  from_max: number | null
  /** Value of the to handle. On a single slider it equals `max`. */
  to: number
  to_percent: number
  to_value: SliderEntry | null
  to_min: number | null
  to_max: number | null
  min_pretty: string
  max_pretty: string
  from_pretty: string
  to_pretty: string
}

export type SliderCallback = (result: SliderResult) => void

/** Options shared with ion.rangeSlider; names and meanings match its docs. */
export interface SliderOptions {
  type?: SliderType
  min?: number
  max?: number
  from?: number
  to?: number
  step?: number
  /** Pick from a list instead of a numeric range. `from`/`to` become indexes. */
  values?: readonly SliderEntry[]
  keyboard?: boolean

  grid?: boolean
  grid_margin?: boolean
  grid_num?: number
  grid_snap?: boolean

  drag_interval?: boolean
  /** Let a dragged handle push the other one instead of stopping at it. */
  drag_over_limit?: boolean
  min_interval?: number
  max_interval?: number

  from_fixed?: boolean
  from_min?: number
  from_max?: number
  from_shadow?: boolean
  to_fixed?: boolean
  to_min?: number
  to_max?: number
  to_shadow?: boolean

  skin?: Skin
  hide_min_max?: boolean
  hide_from_to?: boolean
  force_edges?: boolean
  extra_classes?: string
  /** Inactive, but the value is still submitted with a form. */
  block?: boolean
  /** Inactive, and left out of form submission. */
  disable?: boolean

  prettify_enabled?: boolean
  prettify_separator?: string
  prettify?: ((value: number) => string | number) | null
  prettify_grid?: ((value: number) => string | number) | null
  prettify_min_max?: ((value: number) => string | number) | null
  prefix?: string
  postfix?: string
  min_prefix?: string
  max_prefix?: string
  max_postfix?: string
  decorate_both?: boolean
  values_separator?: string
  input_values_separator?: string

  /** `this` for the callbacks. Only useful with non-arrow functions. */
  scope?: unknown
  onStart?: SliderCallback | null
  onChange?: SliderCallback | null
  onFinish?: SliderCallback | null
  onUpdate?: SliderCallback | null
}

interface SingleValueProps {
  type?: 'single'
  /** Fully controlled value. Update it from `onValueChange`. */
  value?: number
  defaultValue?: number
  onValueChange?: (value: number, result: SliderResult) => void
  onValueCommit?: (value: number, result: SliderResult) => void
}

interface DoubleValueProps {
  type: 'double'
  /** Fully controlled `[from, to]`. Update it from `onValueChange`. */
  value?: readonly [number, number]
  defaultValue?: readonly [number, number]
  onValueChange?: (value: [number, number], result: SliderResult) => void
  onValueCommit?: (value: [number, number], result: SliderResult) => void
}

interface CommonProps extends Omit<SliderOptions, 'type'> {
  /** Alias of `disable`. */
  disabled?: boolean
  /** Name of the hidden form input. */
  name?: string
  /** Id of the form the hidden input belongs to. */
  form?: string
}

export type UseRangeSliderOptions = CommonProps & (SingleValueProps | DoubleValueProps)

export interface LabelInfo {
  kind: 'min' | 'max' | 'from' | 'to' | 'merged' | 'grid'
  /** The formatted text the slider would show. */
  text: string
  /** The value behind the label; for `merged`, the from value. */
  value: number
}

interface ViewProps {
  id?: string
  className?: string
  style?: CSSProperties
  'aria-label'?: string
  'aria-labelledby'?: string
  'aria-describedby'?: string
  /** Accessible names of the two handles of a double slider. Default `['From', 'To']`. */
  handle_labels?: readonly [string, string]
  /** Replace the content of any label. */
  renderLabel?: (label: LabelInfo) => ReactNode
  /** Replace the content of a handle. */
  renderHandle?: (handle: { name: HandleName; value: number; active: boolean }) => ReactNode
}

export type IonRangeSliderProps = UseRangeSliderOptions & ViewProps

export interface IonRangeSliderRef {
  /** Merge options into the slider. A later change of the same prop wins. */
  update: (options?: SliderOptions) => void
  /** Go back to the last `from`/`to` given by props or `update()`. */
  reset: () => void
  /** Focus the first movable handle. */
  focus: () => void
  getResult: () => SliderResult
  readonly element: HTMLDivElement | null
}
