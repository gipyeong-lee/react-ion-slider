import * as React from 'react'
import type { Range, Scale } from './core'
import {
  createScale,
  fitRange,
  handleBounds,
  moveHandle,
  moveInterval,
  nearestIndex,
  stopAt,
  toFraction,
  toNumber,
} from './core'
import type { LabelTexts } from './format'
import { createLabels, createResult, inputValue } from './format'
import type { HandleName, SliderCallback, SliderOptions, SliderResult, UseRangeSliderOptions } from './types'

/** React warns about useLayoutEffect on the server before v19. */
export const useIsomorphicLayoutEffect =
  typeof window === 'undefined' ? React.useEffect : React.useLayoutEffect

/** How far above and below a thin track line a press still counts, in px. */
const TRACK_REACH = 10

interface RawRange {
  from?: number | undefined
  to?: number | undefined
}

interface State {
  raw: RawRange
  /** What `reset()` goes back to. */
  base: RawRange
  /** The `from`/`to` props `raw` was last synced with. */
  seen: RawRange
  /** Options set through `update()`, and the props they shadow. */
  overrides: SliderOptions
  shadowed: SliderOptions
  updates: number
}

interface Drag {
  pointerId: number
  /** `pending`: both handles share the spot, the first movement decides which one moves. */
  mode: HandleName | 'interval' | 'pending'
  /** Pointer position minus the position of what is dragged, as track fractions. */
  grab: number
  startX: number
  startRange: Range
  startFraction: number
}

export type SliderPart =
  'line' | 'bar' | 'handle-from' | 'handle-to' | 'label-from' | 'label-to' | 'label-merged'

type LooseOptions = SliderOptions & {
  disabled?: boolean
  name?: string
  form?: string
  value?: number | readonly [number, number]
  defaultValue?: number | readonly [number, number]
  onValueChange?: (value: never, result: SliderResult) => void
  onValueCommit?: (value: never, result: SliderResult) => void
}

export interface RangeSlider {
  /** Current options with everything set through `update()` applied. */
  options: SliderOptions
  scale: Scale
  range: Range
  labels: LabelTexts
  /** Handle positions on the track, 0 to 1. */
  position: Range
  /** The handle being dragged. */
  active: HandleName | 'interval' | null
  /** The handle used last; draw it on top. */
  lastHandle: HandleName
  /** True for both `disable` and `block`. */
  inactive: boolean
  elementRef: React.RefObject<HTMLDivElement | null>
  getRootProps: () => React.HTMLAttributes<HTMLDivElement> & { ref: React.Ref<HTMLDivElement> }
  /** Marks an element as something the pointer can press or drag. */
  getPartProps: (part: SliderPart) => { 'data-irs-part': SliderPart }
  getHandleProps: (handle: HandleName) => React.HTMLAttributes<HTMLElement> & {
    ref: React.Ref<HTMLSpanElement>
    'data-irs-part': SliderPart
  }
  getInputProps: () => React.InputHTMLAttributes<HTMLInputElement> & { ref: React.Ref<HTMLInputElement> }
  update: (options?: SliderOptions) => void
  reset: () => void
  focus: () => void
  getResult: () => SliderResult
}

const toRaw = (value: LooseOptions['value']): RawRange | undefined => {
  if (value === undefined || value === null) return undefined
  return typeof value === 'object' ? { from: value[0], to: value[1] } : { from: value }
}

const isSameRange = (a: Range, b: Range) => a.from === b.from && a.to === b.to

function isSameOption(a: unknown, b: unknown): boolean {
  // Inline functions change on every render, which says nothing about intent.
  if (typeof a === 'function' && typeof b === 'function') return true
  if (Array.isArray(a) && Array.isArray(b)) {
    return a.length === b.length && a.every((entry, index) => Object.is(entry, b[index]))
  }
  return Object.is(a, b)
}

/** Follow changed props without an effect, so a stale value never reaches the screen. */
function syncState(state: State, props: LooseOptions): State {
  let next = state
  if (!Object.is(props.from, state.seen.from) || !Object.is(props.to, state.seen.to)) {
    const changed: RawRange = {}
    if (!Object.is(props.from, state.seen.from) && props.from !== undefined) changed.from = props.from
    if (!Object.is(props.to, state.seen.to) && props.to !== undefined) changed.to = props.to
    const raw = { ...state.raw, ...changed }
    next = { ...next, raw, base: raw, seen: { from: props.from, to: props.to } }
  }
  const keys = Object.keys(state.overrides) as (keyof SliderOptions)[]
  const stale = keys.filter((key) => !isSameOption(props[key], state.shadowed[key]))
  if (stale.length) {
    const overrides = { ...state.overrides }
    for (const key of stale) delete overrides[key]
    next = { ...next, overrides }
  }
  return next
}

/**
 * All behaviour of the slider without any markup: value model, pointer, keyboard,
 * ARIA and form support. `<IonRangeSlider>` is built on it.
 */
export function useRangeSlider(sliderOptions: UseRangeSliderOptions): RangeSlider {
  const props = sliderOptions as LooseOptions

  const [storedState, setState] = React.useState<State>(() => {
    const raw: RawRange = { ...toRaw(props.defaultValue) }
    if (props.from !== undefined) raw.from = props.from
    if (props.to !== undefined) raw.to = props.to
    return {
      raw,
      base: raw,
      seen: { from: props.from, to: props.to },
      overrides: {},
      shadowed: {},
      updates: 0,
    }
  })
  const state = syncState(storedState, props)
  if (state !== storedState) setState(state)

  const options: SliderOptions = { ...props, ...state.overrides }
  const controlled = toRaw(props.value)
  const raw = controlled ?? state.raw
  const scale = createScale(options)
  const range = fitRange(scale, {
    from: toNumber(raw.from, scale.min),
    to: toNumber(raw.to, scale.max),
  })
  const disabled = !!(options.disable || props.disabled)
  const inactive = disabled || !!options.block

  const [active, setActive] = React.useState<RangeSlider['active']>(null)
  const [lastHandle, setLastHandle] = React.useState<HandleName>('from')

  const elementRef = React.useRef<HTMLDivElement>(null)
  const inputRef = React.useRef<HTMLInputElement>(null)
  const fromRef = React.useRef<HTMLSpanElement>(null)
  const toRef = React.useRef<HTMLSpanElement>(null)
  const drag = React.useRef<Drag | null>(null)
  /** Several pointer events can arrive before React renders; they build on this one. */
  const live = React.useRef(range)
  /** Last range reported in the current gesture. */
  const reported = React.useRef<Range | null>(null)

  const resultOf = (value: Range) =>
    createResult(options, scale, value, { input: inputRef.current, slider: elementRef.current })
  const call = (callback: SliderCallback | null | undefined, value: Range) =>
    callback?.call(options.scope, resultOf(value))
  const toValue = (value: Range) => (scale.double ? [value.from, value.to] : value.from) as never

  const latest = React.useRef({ props, options, range, call, resultOf })
  useIsomorphicLayoutEffect(() => {
    live.current = range
    latest.current = { props, options, range, call, resultOf }
  })

  useIsomorphicLayoutEffect(() => {
    if (!inactive) return
    // Switched off mid-drag: the gesture ends without an onFinish.
    drag.current = null
    setActive(null)
  }, [inactive])

  const started = React.useRef(false)
  React.useEffect(() => {
    if (started.current) return // StrictMode runs effects twice
    started.current = true
    latest.current.call(latest.current.options.onStart, latest.current.range)
  }, [])

  React.useEffect(() => {
    if (state.updates) latest.current.call(latest.current.options.onUpdate, latest.current.range)
  }, [state.updates])

  const formId = props.form
  React.useEffect(() => {
    const form = inputRef.current?.form
    if (!form) return
    const onReset = () => setState((current) => ({ ...current, raw: current.base }))
    form.addEventListener('reset', onReset)
    return () => form.removeEventListener('reset', onReset)
  }, [formId])

  const change = (next: Range) => {
    if (isSameRange(next, live.current)) {
      // A controlled parent may have refused the last move; the pointer is back on its value.
      if (reported.current) reported.current = next
      return
    }
    if (reported.current && isSameRange(next, reported.current)) return
    reported.current = next
    if (!controlled) {
      live.current = next
      setState((current) => ({ ...current, raw: next }))
    }
    call(options.onChange, next)
    props.onValueChange?.(toValue(next), resultOf(next))
  }

  const finish = () => {
    const value = reported.current ?? live.current
    reported.current = null
    call(options.onFinish, value)
    props.onValueCommit?.(toValue(value), resultOf(value))
  }

  const handleElement = (handle: HandleName) => (handle === 'to' ? toRef.current : fromRef.current)

  const activate = (mode: HandleName | 'interval') => {
    setActive(mode)
    if (mode !== 'interval') setLastHandle(mode)
    handleElement(mode === 'to' ? 'to' : 'from')?.focus({ preventScroll: true })
  }

  /** Pointer x as a track fraction. The track ends half a handle inside the element. */
  const fractionAt = (clientX: number) => {
    const element = elementRef.current
    const rect = element?.getBoundingClientRect()
    if (!element || !rect?.width) return null
    // offsetWidth ignores CSS transforms, the rect includes them.
    const zoom = element.offsetWidth ? rect.width / element.offsetWidth : 1
    const handleWidth = (fromRef.current?.offsetWidth ?? 0) * zoom
    return (clientX - rect.left - handleWidth / 2) / (rect.width - handleWidth || 1)
  }

  const pressedPart = (event: React.PointerEvent): SliderPart | null => {
    const root = elementRef.current
    const target = event.target as Element
    const part = target.closest?.('[data-irs-part]')
    if (part && root?.contains(part)) return part.getAttribute('data-irs-part') as SliderPart
    // Some skins draw a 2–4px line, too thin to hit with a finger.
    const line = root?.querySelector('[data-irs-part="line"]')?.getBoundingClientRect()
    const isNear =
      line && event.clientY >= line.top - TRACK_REACH && event.clientY <= line.bottom + TRACK_REACH
    return isNear ? 'line' : null
  }

  const nearestHandle = (fraction: number): HandleName => {
    if (!scale.double || scale.toFixed) return 'from'
    if (scale.fromFixed) return 'to'
    const from = toFraction(scale, live.current.from)
    const to = toFraction(scale, live.current.to)
    if (from === to) return fraction < from ? 'from' : 'to'
    return Math.abs(fraction - from) < Math.abs(fraction - to) ? 'from' : 'to'
  }

  const dragTo = (current: Drag, fraction: number) => {
    const span = scale.max - scale.min
    if (current.mode === 'interval') {
      change(moveInterval(scale, current.startRange, (fraction - current.startFraction) * span))
    } else if (current.mode !== 'pending') {
      change(moveHandle(scale, live.current, current.mode, scale.min + (fraction - current.grab) * span))
    }
  }

  const onPointerDown = (event: React.PointerEvent<HTMLDivElement>) => {
    if (inactive || drag.current || event.button !== 0) return
    const part = pressedPart(event)
    const fraction = fractionAt(event.clientX)
    if (!part || fraction === null) return

    const start = live.current
    const press: Drag = {
      pointerId: event.pointerId,
      mode: 'from',
      grab: 0,
      startX: event.clientX,
      startRange: start,
      startFraction: fraction,
    }
    const canDragInterval = scale.double && !!options.drag_interval
    const isTrack = part === 'line' || (part === 'bar' && !canDragInterval)

    if (isTrack && canDragInterval) {
      press.mode = 'interval'
      // Bring the middle of the interval under the pointer.
      press.startFraction = (toFraction(scale, start.from) + toFraction(scale, start.to)) / 2
    } else if (isTrack) {
      press.mode = nearestHandle(fraction)
    } else if (canDragInterval && (part === 'bar' || part === 'label-merged')) {
      press.mode = 'interval'
    } else {
      const isTo = part === 'handle-to' || part === 'label-to'
      press.mode = part === 'label-merged' ? nearestHandle(fraction) : isTo ? 'to' : 'from'
      press.grab = fraction - toFraction(scale, start[press.mode])
      if (scale.double && start.from === start.to) {
        press.mode = scale.fromFixed ? 'to' : scale.toFixed ? 'from' : 'pending'
      }
    }

    drag.current = press
    reported.current = null
    event.currentTarget.setPointerCapture?.(event.pointerId)
    activate(press.mode === 'pending' ? lastHandle : press.mode)
    if (isTrack) dragTo(press, fraction)
  }

  const onPointerMove = (event: React.PointerEvent) => {
    const current = drag.current
    // A press that has not moved must not re-snap the value.
    if (!current || current.pointerId !== event.pointerId || event.clientX === current.startX) return
    if (current.mode === 'pending') {
      current.mode = event.clientX < current.startX ? 'from' : 'to'
      activate(current.mode)
    }
    current.startX = Number.NaN
    const fraction = fractionAt(event.clientX)
    if (fraction !== null) dragTo(current, fraction)
  }

  const onPointerEnd = (event: React.PointerEvent) => {
    if (!drag.current || drag.current.pointerId !== event.pointerId) return
    drag.current = null
    setActive(null)
    finish()
  }

  const onKeyDown = (handle: HandleName) => (event: React.KeyboardEvent) => {
    if (inactive || options.keyboard === false || drag.current) return
    if (event.ctrlKey || event.metaKey || event.altKey) return
    const page = Math.max(1, Math.round(scale.last / 10))
    const index = nearestIndex(scale, live.current[handle])
    let target: number
    switch (event.key.length === 1 ? event.key.toLowerCase() : event.key) {
      case 'ArrowLeft':
      case 'ArrowDown':
      case 'a':
      case 's':
        target = index - 1
        break
      case 'ArrowRight':
      case 'ArrowUp':
      case 'd':
      case 'w':
        target = index + 1
        break
      case 'PageDown':
        target = index - page
        break
      case 'PageUp':
        target = index + page
        break
      case 'Home':
        target = 0
        break
      case 'End':
        target = scale.last
        break
      default:
        return
    }
    event.preventDefault()
    reported.current = null
    setLastHandle(handle)
    change(moveHandle(scale, live.current, handle, stopAt(scale, target)))
    finish()
  }

  const update = React.useCallback((changes: SliderOptions = {}) => {
    const { from, to, ...rest } = changes
    setState((current) => {
      const { props: currentProps, range: currentRange } = latest.current
      const nextRaw = { ...current.raw }
      if (from !== undefined) nextRaw.from = from
      if (to !== undefined) nextRaw.to = to
      const shadowed: Record<string, unknown> = { ...current.shadowed }
      for (const key of Object.keys(rest)) shadowed[key] = currentProps[key as keyof SliderOptions]
      // An unset `from` follows `min`; once updated, the slider keeps the value it shows.
      nextRaw.from ??= currentRange.from
      return {
        ...current,
        raw: nextRaw,
        base: nextRaw,
        overrides: { ...current.overrides, ...rest },
        shadowed: shadowed as SliderOptions,
        updates: current.updates + 1,
      }
    })
  }, [])

  const reset = React.useCallback(() => {
    setState((current) => ({ ...current, raw: current.base, updates: current.updates + 1 }))
  }, [])

  const focus = React.useCallback(() => {
    const skipFrom = latest.current.options.from_fixed && toRef.current
    ;(skipFrom ? toRef.current : fromRef.current)?.focus()
  }, [])

  const getResult = React.useCallback(() => latest.current.resultOf(live.current), [])

  const labels = createLabels(options, scale, range)

  return {
    options,
    scale,
    range,
    labels,
    position: { from: toFraction(scale, range.from), to: toFraction(scale, range.to) },
    active,
    lastHandle,
    inactive,
    elementRef,
    getRootProps: () => ({
      ref: elementRef,
      onPointerDown,
      onPointerMove,
      onPointerUp: onPointerEnd,
      onPointerCancel: onPointerEnd,
      onLostPointerCapture: onPointerEnd,
      // Keeps the browser from moving focus off the handle that was just focused.
      onMouseDown: (event) => {
        if (!inactive && event.button === 0) event.preventDefault()
      },
    }),
    getPartProps: (part) => ({ 'data-irs-part': part }),
    getHandleProps: (handle) => {
      const [low, high] = handleBounds(scale, range, handle)
      const fixed = handle === 'from' ? scale.fromFixed : scale.toFixed
      return {
        ref: handle === 'from' ? fromRef : toRef,
        'data-irs-part': handle === 'from' ? 'handle-from' : 'handle-to',
        role: 'slider',
        tabIndex: inactive ? -1 : 0,
        'aria-orientation': 'horizontal',
        'aria-valuemin': Math.min(low, range[handle]),
        'aria-valuemax': Math.max(high, range[handle]),
        'aria-valuenow': range[handle],
        'aria-valuetext': labels[handle],
        'aria-disabled': inactive || undefined,
        'aria-readonly': fixed || undefined,
        onKeyDown: onKeyDown(handle),
      }
    },
    getInputProps: () => ({
      ref: inputRef,
      type: 'hidden',
      name: props.name,
      form: props.form,
      disabled,
      value: inputValue(options, scale, range),
    }),
    update,
    reset,
    focus,
    getResult,
  }
}
