import * as React from 'react'
import { createGrid, createScale } from './core'
import { pretty } from './format'
import type { LabelInfo, SliderOptions } from './types'
import { useIsomorphicLayoutEffect } from './useRangeSlider'

interface GridProps {
  options: SliderOptions
  renderLabel?: ((label: LabelInfo) => React.ReactNode) | undefined
}

/** Everything the grid's output depends on. Handle positions are not in here. */
const GRID_OPTIONS = [
  'min',
  'max',
  'step',
  'skin',
  'grid_num',
  'grid_snap',
  'grid_margin',
  'force_edges',
  'prettify',
  'prettify_grid',
  'prettify_enabled',
  'prettify_separator',
] as const

function isSameList(a: SliderOptions['values'], b: SliderOptions['values']) {
  return a === b || (!!a && !!b && a.length === b.length && a.every((entry, index) => entry === b[index]))
}

function isSameGrid(previous: GridProps, next: GridProps) {
  return (
    previous.renderLabel === next.renderLabel &&
    isSameList(previous.options.values, next.options.values) &&
    GRID_OPTIONS.every((key) => Object.is(previous.options[key], next.options[key]))
  )
}

/** Hide labels that would overlap. The first always stays, and so does the last if it fits. */
function layoutGrid(grid: HTMLElement, forceEdges: boolean) {
  const width = grid.offsetWidth
  if (!width) return
  const labels = Array.from(grid.querySelectorAll<HTMLElement>('.irs-grid-text'))
  // Read everything first, then write: one layout pass however many labels there are.
  const boxes = labels.map((label) => {
    const size = label.offsetWidth
    const natural = label.offsetLeft - size / 2
    const left = forceEdges ? Math.max(0, Math.min(natural, width - size)) : natural
    return { left, right: left + size, shift: left - natural }
  })
  const final = boxes[boxes.length - 1]
  let edge = Number.NEGATIVE_INFINITY
  labels.forEach((label, index) => {
    const box = boxes[index]
    if (!box || !final) return
    const isEnd = index === 0 || index === boxes.length - 1
    const visible = box.left >= edge && (isEnd || box.right <= final.left)
    if (visible) edge = box.right
    label.style.visibility = visible ? '' : 'hidden'
    label.style.setProperty('--irs-shift', `${box.shift}px`)
  })
}

export const Grid = React.memo(function Grid({ options, renderLabel }: GridProps) {
  const ref = React.useRef<HTMLSpanElement>(null)
  const scale = createScale(options)
  const ticks = createGrid(scale, options.grid_num, !!options.grid_snap)
  const forceEdges = !!options.force_edges

  useIsomorphicLayoutEffect(() => {
    const grid = ref.current
    if (!grid) return
    const layout = () => layoutGrid(grid, forceEdges)
    layout()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(layout)
    observer.observe(grid)
    return () => observer.disconnect()
  })

  return (
    <span
      ref={ref}
      className={options.grid_margin === false ? 'irs-grid irs-grid--full' : 'irs-grid'}
      aria-hidden="true"
    >
      {ticks.map(({ position, value }) => {
        const style = { '--irs-p': position } as React.CSSProperties
        if (value === null) return <span key={`s${position}`} className="irs-grid-pol small" style={style} />
        const text = pretty(options, scale, value, 'prettify_grid')
        return (
          <React.Fragment key={value}>
            <span className="irs-grid-pol" style={style} />
            <span className="irs-grid-text" style={style}>
              {renderLabel ? renderLabel({ kind: 'grid', text, value }) : text}
            </span>
          </React.Fragment>
        )
      })}
    </span>
  )
}, isSameGrid)
