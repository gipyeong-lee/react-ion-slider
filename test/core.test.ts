import { describe, expect, it } from 'vitest'
import type { Range } from '../src/core'
import {
  createGrid,
  createScale,
  fitRange,
  moveHandle,
  moveInterval,
  nearestIndex,
  stopAt,
} from '../src/core'
import type { SliderOptions } from '../src/types'

const stops = (options: SliderOptions) => {
  const scale = createScale(options)
  return Array.from({ length: scale.last + 1 }, (_, index) => stopAt(scale, index))
}
const scaleOf = (options: SliderOptions) => createScale({ type: 'double', min: 0, max: 100, ...options })

describe('scale', () => {
  it('has no floating point noise', () => {
    expect(stops({ min: 0, max: 0.7, step: 0.1 })).toEqual([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7])
    expect(stops({ min: -0.3, max: 0.3, step: 0.1 })).toEqual([-0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3])
    expect(stops({ min: 0, max: 5e-7, step: 1e-7 })).toHaveLength(6)
  })

  it('always reaches max, also when it is off the step', () => {
    expect(stops({ min: 0, max: 3.3, step: 1 })).toEqual([0, 1, 2, 3, 3.3])
    expect(stops({ min: 0, max: 10, step: 25 })).toEqual([0, 10])
  })

  it('counts steps from a fractional min', () => {
    expect(stops({ min: 0.5, max: 3.5, step: 1 })).toEqual([0.5, 1.5, 2.5, 3.5])
  })

  it('falls back on unusable input', () => {
    expect(createScale({ min: Number.NaN, max: undefined, step: 0 })).toMatchObject({
      min: 10,
      max: 100,
      step: 1,
    })
    expect(createScale({ min: 5, max: 1 })).toMatchObject({ min: 5, max: 5, last: 0 })
    expect(createScale({ min: '20' as never, max: '40' as never })).toMatchObject({ min: 20, max: 40 })
    expect(createScale({ min: 200 })).toMatchObject({ min: 200, max: 200 })
  })

  it('finds the nearest stop next to a short last step', () => {
    const scale = createScale({ min: 0, max: 3.3, step: 1 })
    expect(stopAt(scale, nearestIndex(scale, 3.1))).toBe(3)
    expect(stopAt(scale, nearestIndex(scale, 3.2))).toBe(3.3)
  })
})

describe('fitRange', () => {
  it.each<[string, SliderOptions, Range, Range]>([
    ['clamps to the scale', {}, { from: -5, to: 500 }, { from: 0, to: 100 }],
    ['uncrosses the handles', {}, { from: 80, to: 20 }, { from: 80, to: 80 }],
    ['rounds limits inwards', { step: 10, from_min: 15 }, { from: 0, to: 100 }, { from: 20, to: 100 }],
    ['applies min_interval', { min_interval: 30 }, { from: 50, to: 60 }, { from: 50, to: 80 }],
    ['applies min_interval at the end', { min_interval: 30 }, { from: 90, to: 95 }, { from: 70, to: 100 }],
    ['applies max_interval', { max_interval: 10 }, { from: 20, to: 90 }, { from: 20, to: 30 }],
    [
      'keeps a fixed to handle',
      { max_interval: 10, to_fixed: true },
      { from: 20, to: 90 },
      { from: 80, to: 90 },
    ],
  ])('%s', (_, options, input, expected) => {
    expect(fitRange(scaleOf(options), input)).toEqual(expected)
  })
})

describe('moveHandle', () => {
  it('stops at the other handle', () => {
    expect(moveHandle(scaleOf({}), { from: 20, to: 40 }, 'from', 70)).toEqual({ from: 40, to: 40 })
  })
  it('keeps the interval limits', () => {
    const scale = scaleOf({ min_interval: 5, max_interval: 30 })
    expect(moveHandle(scale, { from: 20, to: 40 }, 'from', 70)).toEqual({ from: 35, to: 40 })
    expect(moveHandle(scale, { from: 20, to: 40 }, 'to', 90)).toEqual({ from: 20, to: 50 })
  })
  it('pushes the other handle with drag_over_limit', () => {
    const scale = scaleOf({ drag_over_limit: true, min_interval: 5 })
    expect(moveHandle(scale, { from: 20, to: 40 }, 'from', 70)).toEqual({ from: 70, to: 75 })
    expect(moveHandle(scale, { from: 20, to: 40 }, 'from', 100)).toEqual({ from: 95, to: 100 })
    expect(moveHandle(scale, { from: 20, to: 40 }, 'to', 0)).toEqual({ from: 0, to: 5 })
  })
  it('does not push a fixed handle', () => {
    const scale = scaleOf({ drag_over_limit: true, to_fixed: true })
    expect(moveHandle(scale, { from: 20, to: 40 }, 'from', 70)).toEqual({ from: 40, to: 40 })
  })
  it('ignores a fixed handle', () => {
    expect(moveHandle(scaleOf({ from_fixed: true }), { from: 20, to: 40 }, 'from', 30).from).toBe(20)
  })
})

describe('moveInterval', () => {
  it('keeps its width at the edges and at handle limits', () => {
    expect(moveInterval(scaleOf({}), { from: 20, to: 40 }, 500)).toEqual({ from: 80, to: 100 })
    expect(moveInterval(scaleOf({ from_min: 10 }), { from: 20, to: 40 }, -500)).toEqual({ from: 10, to: 30 })
  })
})

describe('invariants', () => {
  // A small deterministic generator: failures must be reproducible.
  let seed = 42
  const random = () => {
    seed = (seed * 1664525 + 1013904223) % 4294967296
    return seed / 4294967296
  }
  const pick = <T>(...items: T[]) => items[Math.floor(random() * items.length)] as T

  it('no move ever leaves the limits, crosses the handles or lands between stops', () => {
    for (let round = 0; round < 3000; round++) {
      const min = pick(0, -50, 0.5, -0.3)
      const options: SliderOptions = {
        type: 'double',
        min,
        max: min + pick(100, 33.3, 7),
        step: pick(1, 0.1, 2.5, 7),
        min_interval: pick(undefined, 5),
        max_interval: pick(undefined, 20),
        drag_over_limit: pick(true, false),
        from_min: pick(undefined, min + 1),
        to_max: pick(undefined, min + 6.5),
      }
      const scale = createScale(options)
      const span = scale.max - scale.min
      const somewhere = () => scale.min + (random() * 1.4 - 0.2) * span
      let range = fitRange(scale, { from: somewhere(), to: somewhere() })
      expect(fitRange(scale, range), JSON.stringify(options)).toEqual(range)
      for (let move = 0; move < 6; move++) {
        const before = range
        range =
          random() < 0.3
            ? moveInterval(scale, range, (random() - 0.5) * span)
            : moveHandle(scale, range, pick('from', 'to'), somewhere())
        const context = JSON.stringify({ options, before, range })
        expect(range.from, context).toBeLessThanOrEqual(range.to)
        expect(range.from, context).toBeGreaterThanOrEqual(scale.min)
        expect(range.to, context).toBeLessThanOrEqual(scale.max)
        expect(stopAt(scale, nearestIndex(scale, range.from)), context).toBe(range.from)
        expect(stopAt(scale, nearestIndex(scale, range.to)), context).toBe(range.to)
        if (range !== before) {
          expect(range.to - range.from, context).toBeGreaterThanOrEqual(scale.minInterval - 1e-6)
          expect(range.to - range.from, context).toBeLessThanOrEqual(scale.maxInterval + 1e-6)
        }
      }
    }
  })
})

describe('grid', () => {
  const labels = (options: SliderOptions) =>
    createGrid(createScale(options), options.grid_num, !!options.grid_snap)
      .map((tick) => tick.value)
      .filter((value) => value !== null)

  it('only labels reachable values', () => {
    expect(labels({ min: 0, max: 100 })).toEqual([0, 25, 50, 75, 100])
    expect(labels({ min: 0, max: 100, step: 10 })).toEqual([0, 20, 40, 60, 80, 100])
    expect(labels({ min: 0, max: 3.3, step: 1, grid_snap: true })).toEqual([0, 1, 2, 3, 3.3])
  })
  it('stays bounded for huge ranges and bad input', () => {
    expect(labels({ min: 0, max: 1e9, grid_snap: true })).toHaveLength(51)
    expect(labels({ min: 0, max: 100, grid_num: 0 })).toHaveLength(5)
    expect(labels({ min: 5, max: 5 })).toEqual([5])
  })
  it('has one label per entry', () => {
    expect(labels({ values: ['a', 'b', 'c'] })).toEqual([0, 1, 2])
  })
})
