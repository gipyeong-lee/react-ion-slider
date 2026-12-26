import * as React from 'react'
import type { Scale } from './core'
import { toFraction, toNumber } from './core'
import { Grid } from './Grid'
import type { HandleName, IonRangeSliderProps, IonRangeSliderRef, LabelInfo, SliderOptions } from './types'
import { useIsomorphicLayoutEffect, useRangeSlider } from './useRangeSlider'

const at = (position: number) => ({ '--irs-p': position }) as React.CSSProperties
const between = (start: number, end: number) =>
  ({ '--irs-p': start, '--irs-w': end - start }) as React.CSSProperties

interface LabelNodes {
  min: HTMLElement | null
  max: HTMLElement | null
  from: HTMLElement | null
  to: HTMLElement | null
  merged: HTMLElement | null
}

/**
 * Decide which labels fit. Positions come from CSS; only what depends on text width
 * is done here, straight on the DOM, so a drag never needs a second React render.
 */
function layoutLabels(root: HTMLElement, nodes: LabelNodes, equal: boolean, forceEdges: boolean) {
  const width = root.offsetWidth
  if (!width) return

  const measure = (node: HTMLElement | null) => {
    if (!node) return null
    const size = node.offsetWidth
    const natural = node.offsetLeft - size / 2
    const left = forceEdges ? Math.max(0, Math.min(natural, width - size)) : natural
    return { left, right: left + size, shift: left - natural }
  }
  const minSize = nodes.min?.offsetWidth ?? 0
  const maxSize = nodes.max?.offsetWidth ?? 0
  const from = measure(nodes.from)
  const to = measure(nodes.to)
  const merged = measure(nodes.merged)

  const isMerged = !!(from && to && merged && (equal || from.right >= to.left))
  const shown = isMerged ? [merged] : [from, to]
  let left = Number.POSITIVE_INFINITY
  let right = Number.NEGATIVE_INFINITY
  for (const box of shown) {
    if (!box) continue
    left = Math.min(left, box.left)
    right = Math.max(right, box.right)
  }

  const show = (node: HTMLElement | null, visible: boolean, shift = 0) => {
    if (!node) return
    node.style.visibility = visible ? 'visible' : 'hidden'
    node.style.setProperty('--irs-shift', `${shift}px`)
  }
  show(nodes.from, !isMerged, from?.shift)
  show(nodes.to, !isMerged, to?.shift)
  show(nodes.merged, isMerged, merged?.shift)
  show(nodes.min, left > minSize)
  show(nodes.max, right < width - maxSize)
}

function shadowStyle(options: SliderOptions, scale: Scale, handle: HandleName) {
  const low = options[`${handle}_min`]
  const high = options[`${handle}_max`]
  if (!options[`${handle}_shadow`] || (low === undefined && high === undefined)) return null
  const limit = (value: unknown, fallback: number) =>
    toFraction(scale, Math.max(scale.min, Math.min(scale.max, toNumber(value, fallback))))
  return between(limit(low, scale.min), limit(high, scale.max))
}

const join = (...names: (string | false | undefined)[]) => names.filter(Boolean).join(' ')

export const IonRangeSlider = React.forwardRef<IonRangeSliderRef, IonRangeSliderProps>(
  function IonRangeSlider(props, ref) {
    const slider = useRangeSlider(props)
    const { options, scale, range, labels, position, active, elementRef, getPartProps } = slider
    const { update, reset, focus, getResult } = slider
    const { renderLabel, renderHandle } = props
    const { double } = scale

    React.useImperativeHandle(
      ref,
      () => ({
        update,
        reset,
        focus,
        getResult,
        get element() {
          return elementRef.current
        },
      }),
      [update, reset, focus, getResult, elementRef],
    )

    const minRef = React.useRef<HTMLSpanElement>(null)
    const maxRef = React.useRef<HTMLSpanElement>(null)
    const fromRef = React.useRef<HTMLSpanElement>(null)
    const toRef = React.useRef<HTMLSpanElement>(null)
    const mergedRef = React.useRef<HTMLSpanElement>(null)

    const layout = () => {
      if (!elementRef.current) return
      const nodes = {
        min: minRef.current,
        max: maxRef.current,
        from: fromRef.current,
        to: toRef.current,
        merged: mergedRef.current,
      }
      layoutLabels(elementRef.current, nodes, range.from === range.to, !!options.force_edges)
    }
    const latestLayout = React.useRef(layout)
    useIsomorphicLayoutEffect(() => {
      latestLayout.current = layout
      layout()
    })
    React.useEffect(() => {
      // Also runs when a slider in a hidden tab or dialog is shown.
      if (!elementRef.current || typeof ResizeObserver === 'undefined') return
      const observer = new ResizeObserver(() => latestLayout.current())
      observer.observe(elementRef.current)
      return () => observer.disconnect()
    }, [elementRef])

    const content = (kind: LabelInfo['kind'], text: string, value: number) =>
      renderLabel ? renderLabel({ kind, text, value }) : text

    // The roles come from getHandleProps and the `role` below, which the linter cannot follow.
    const renderSliderHandle = (name: HandleName) => {
      const names = props.handle_labels ?? ['From', 'To']
      const label = double ? names[name === 'from' ? 0 : 1] : props['aria-label']
      return (
        <span
          {...slider.getHandleProps(name)}
          className={join(
            'irs-handle',
            double ? name : 'single',
            active === name && 'state_hover',
            double && slider.lastHandle === name && 'type_last',
          )}
          style={at(position[name])}
          aria-label={label}
          aria-labelledby={double ? undefined : props['aria-labelledby']}
          aria-describedby={props['aria-describedby']}
        >
          {renderHandle ? (
            renderHandle({ name, value: range[name], active: active === name })
          ) : (
            <>
              <i />
              <i />
              <i />
            </>
          )}
        </span>
      )
    }

    const fromShadow = shadowStyle(options, scale, 'from')
    const toShadow = double ? shadowStyle(options, scale, 'to') : null

    return (
      <div
        {...slider.getRootProps()}
        id={props.id}
        style={props.style}
        className={join(
          'irs',
          `irs--${options.skin ?? 'flat'}`,
          options.grid && 'irs-with-grid',
          slider.inactive && 'irs-disabled',
          active !== null && 'irs-dragging',
          options.extra_classes,
          props.className,
        )}
        role={double ? 'group' : undefined}
        aria-label={double ? props['aria-label'] : undefined}
        aria-labelledby={double ? props['aria-labelledby'] : undefined}
      >
        <span className="irs-line" {...getPartProps('line')} />
        <span
          className={join(
            'irs-bar',
            !double && 'irs-bar--single',
            double && options.drag_interval && 'irs-bar--drag',
          )}
          style={double ? between(position.from, position.to) : at(position.from)}
          {...getPartProps('bar')}
        />
        {fromShadow && (
          <span className={join('irs-shadow', double ? 'shadow-from' : 'shadow-single')} style={fromShadow} />
        )}
        {toShadow && <span className="irs-shadow shadow-to" style={toShadow} />}

        {/* The handles carry the same text for assistive technology. */}
        {!options.hide_min_max && (
          <>
            <span ref={minRef} className="irs-min" aria-hidden="true">
              {content('min', labels.min, scale.min)}
            </span>
            <span ref={maxRef} className="irs-max" aria-hidden="true">
              {content('max', labels.max, scale.max)}
            </span>
          </>
        )}
        {!options.hide_from_to && (
          <>
            <span
              ref={fromRef}
              className={double ? 'irs-from' : 'irs-single'}
              style={at(position.from)}
              aria-hidden="true"
              {...getPartProps('label-from')}
            >
              {content('from', labels.from, range.from)}
            </span>
            {double && (
              <>
                <span
                  ref={toRef}
                  className="irs-to"
                  style={at(position.to)}
                  aria-hidden="true"
                  {...getPartProps('label-to')}
                >
                  {content('to', labels.to, range.to)}
                </span>
                <span
                  ref={mergedRef}
                  className="irs-single"
                  style={{ ...at((position.from + position.to) / 2), visibility: 'hidden' }}
                  aria-hidden="true"
                  {...getPartProps('label-merged')}
                >
                  {content('merged', labels.merged, range.from)}
                </span>
              </>
            )}
          </>
        )}

        {options.grid && <Grid options={options} renderLabel={renderLabel} />}
        {renderSliderHandle('from')}
        {double && renderSliderHandle('to')}
        <input {...slider.getInputProps()} />
      </div>
    )
  },
)
