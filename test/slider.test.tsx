import { act, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import * as React from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { IonRangeSliderProps, IonRangeSliderRef, SliderResult, UseRangeSliderOptions } from '../src'
import IonRangeSlider, { IonRangeSlider as Named, useRangeSlider } from '../src'

// jsdom has no layout: the track is 100px wide and handles are 0px, so 1px = 1%.
beforeEach(() => {
  vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 100, 10))
})

const handles = () => screen.getAllByRole('slider')
const handle = (index: number) => handles()[index] as HTMLElement
const values = () => handles().map((handle) => Number(handle.getAttribute('aria-valuenow')))
const root = (container: HTMLElement) => container.querySelector('.irs') as HTMLElement
const input = (container: HTMLElement) => container.querySelector('input') as HTMLInputElement
const part = (container: HTMLElement, selector: string) => container.querySelector(selector) as HTMLElement

const down = (element: Element, clientX: number, init = {}) =>
  fireEvent.pointerDown(element, { pointerId: 1, button: 0, clientX, ...init })
const move = (element: Element, clientX: number, init = {}) =>
  fireEvent.pointerMove(element, { pointerId: 1, clientX, ...init })
const up = (element: Element) => fireEvent.pointerUp(element, { pointerId: 1 })

const base = { min: 0, max: 100 } as const

describe('props', () => {
  it('has a default and a named export', () => expect(IonRangeSlider).toBe(Named))

  it('starts like ion.rangeSlider: 10 to 100, on min, flat skin', () => {
    const { container } = render(<IonRangeSlider />)
    expect(values()).toEqual([10])
    expect(root(container)).toHaveClass('irs', 'irs--flat')
  })

  it('follows changed props: disable (#7), from, min, type', () => {
    const { container, rerender } = render(<IonRangeSlider {...base} from={20} />)
    rerender(<IonRangeSlider {...base} from={30} disable />)
    expect(values()).toEqual([30])
    expect(root(container)).toHaveClass('irs-disabled')
    expect(input(container)).toBeDisabled()
    rerender(<IonRangeSlider {...base} from={30} min={50} />)
    expect(values()).toEqual([50])
    rerender(<IonRangeSlider {...base} from={30} type="double" to={60} />)
    expect(values()).toEqual([30, 60])
  })

  it('keeps the user value when the parent re-renders with the same props', () => {
    // v1 passed every prop to update() on each render and jumped back to `from`.
    const { rerender } = render(<IonRangeSlider {...base} from={20} prettify={(n) => n} />)
    fireEvent.keyDown(handle(0), { key: 'ArrowRight' })
    rerender(<IonRangeSlider {...base} from={20} prettify={(n) => n} />)
    expect(values()).toEqual([21])
  })

  it('passes id, className, style and extra_classes on', () => {
    const { container } = render(
      <IonRangeSlider id="x" className="mine" extra_classes="more" style={{ width: 50 }} />,
    )
    expect(root(container)).toHaveClass('mine', 'more')
    expect(root(container)).toHaveAttribute('id', 'x')
    expect(root(container).style.width).toBe('50px')
  })
})

describe('labels', () => {
  const texts = (props: IonRangeSliderProps) => {
    const { container, unmount } = render(<IonRangeSlider {...props} />)
    const text = (name: string) => container.querySelector(name)?.textContent
    const result = {
      min: text('.irs-min'),
      max: text('.irs-max'),
      from: text('.irs-from'),
      to: text('.irs-to'),
      single: text('.irs-single'),
    }
    unmount()
    return result
  }

  it('groups thousands, never decimals', () => {
    expect(texts({ min: -1234567, max: 1234.5678, step: 0.0001 })).toMatchObject({
      min: '-1 234 567',
      max: '1 234.5678',
    })
    expect(texts({ min: 0, max: 1000, prettify_separator: '$&' }).max).toBe('1$&000')
    expect(texts({ min: 0, max: 1000, prettify_enabled: false }).max).toBe('1000')
  })

  it('decorates', () => {
    const money = {
      ...base,
      type: 'double',
      from: 10,
      to: 100,
      prefix: '$',
      postfix: 'k',
      max_postfix: '+',
    } as const
    expect(texts(money)).toMatchObject({ from: '$10k', to: '$100+ k', single: '$10k — $100+ k' })
    expect(texts({ ...money, max_postfix: '', decorate_both: false, values_separator: ' to ' }).single).toBe(
      '$10 to 100k',
    )
    expect(texts({ ...base, min_prefix: '<', max_prefix: '>' })).toMatchObject({
      min: '<0',
      max: '>100',
      single: '<0',
    })
  })

  it('uses the prettify functions', () => {
    const { container } = render(
      <IonRangeSlider
        {...base}
        grid
        prettify={(n) => `${n}%`}
        prettify_min_max={(n) => `[${n}]`}
        prettify_grid={(n) => `g${n}`}
      />,
    )
    expect(part(container, '.irs-single')).toHaveTextContent('0%')
    expect(part(container, '.irs-max')).toHaveTextContent('[100]')
    expect(part(container, '.irs-grid-text')).toHaveTextContent('g0')
  })

  it('renders text as text, not HTML', () => {
    const { container } = render(<IonRangeSlider values={['<img src=x onerror=alert(1)>', 'b']} />)
    expect(container.querySelector('img')).toBeNull()
  })

  it('can be hidden and replaced', () => {
    const { container, rerender } = render(<IonRangeSlider {...base} hide_min_max hide_from_to />)
    expect(container.querySelector('.irs-min, .irs-max, .irs-single')).toBeNull()
    rerender(
      <IonRangeSlider
        {...base}
        renderLabel={({ kind, text }) => <b>{`${kind}:${text}`}</b>}
        renderHandle={({ name }) => <u>{name}</u>}
      />,
    )
    expect(part(container, '.irs-single b')).toHaveTextContent('from:0')
    expect(part(container, '.irs-handle u')).toHaveTextContent('from')
  })
})

describe('pointer', () => {
  it('drags, reports each value once, and finishes once', () => {
    const onChange = vi.fn()
    const onFinish = vi.fn()
    const { container } = render(
      <IonRangeSlider {...base} from={20} onChange={onChange} onFinish={onFinish} />,
    )
    down(handle(0), 21) // grabbed 1px off its center
    expect(handles()[0]).toHaveFocus()
    for (const x of [31, 31.2, 41]) move(root(container), x)
    up(root(container))
    fireEvent.lostPointerCapture(root(container), { pointerId: 1 })
    expect(onChange.mock.calls.map(([result]) => result.from)).toEqual([30, 40])
    expect(onFinish).toHaveBeenCalledTimes(1)
    expect(onFinish.mock.calls[0]?.[0].from).toBe(40)
  })

  it('handles several moves inside one React batch', () => {
    const onChange = vi.fn()
    const { container } = render(
      <IonRangeSlider {...base} type="double" from={20} to={40} onChange={onChange} />,
    )
    down(handle(0), 20)
    act(() => {
      for (const x of [25, 30, 35]) move(root(container), x)
    })
    expect(onChange.mock.calls.map(([result]) => result.from)).toEqual([25, 30, 35])
    expect(values()).toEqual([35, 40])
  })

  it('a press without movement changes nothing', () => {
    const onChange = vi.fn()
    const { container } = render(<IonRangeSlider {...base} from={20} onChange={onChange} />)
    down(handle(0), 24)
    move(root(container), 24)
    up(root(container))
    expect(onChange).not.toHaveBeenCalled()
  })

  it('a press on the track moves the nearest free handle and keeps dragging', () => {
    const { container, rerender } = render(<IonRangeSlider {...base} type="double" from={20} to={80} />)
    down(part(container, '.irs-line'), 60)
    expect(values()).toEqual([20, 60])
    move(root(container), 65)
    up(root(container))
    expect(values()).toEqual([20, 65])
    rerender(<IonRangeSlider {...base} type="double" from={20} to={80} to_fixed />)
    down(part(container, '.irs-line'), 60)
    expect(values()[0]).toBe(60)
  })

  it('separates handles that share a value, also at the ends', () => {
    for (const [at, target, expected] of [
      [100, 70, [70, 100]],
      [0, 30, [0, 30]],
    ] as const) {
      const { container, unmount } = render(<IonRangeSlider {...base} type="double" from={at} to={at} />)
      down(handle(1), at)
      move(root(container), target)
      up(root(container))
      expect(values()).toEqual(expected)
      unmount()
    }
  })

  it('drags the interval by its bar', () => {
    const { container } = render(<IonRangeSlider {...base} type="double" from={20} to={40} drag_interval />)
    down(part(container, '.irs-bar'), 25)
    move(root(container), 55)
    expect(values()).toEqual([50, 70])
    move(root(container), 500)
    expect(values()).toEqual([80, 100])
    up(root(container))
    down(part(container, '.irs-line'), 50)
    expect(values()).toEqual([40, 60])
  })

  it('ignores other buttons, other fingers and inactive sliders', () => {
    const { container, rerender } = render(<IonRangeSlider {...base} from={20} />)
    down(part(container, '.irs-line'), 60, { button: 2 })
    expect(values()).toEqual([20])
    down(handle(0), 20)
    move(root(container), 90, { pointerId: 2 })
    expect(values()).toEqual([20])
    up(root(container))
    rerender(<IonRangeSlider {...base} from={20} block />)
    down(part(container, '.irs-line'), 60)
    expect(values()).toEqual([20])
    expect(input(container)).toBeEnabled()
  })

  it('ends a drag silently when it gets disabled', () => {
    const onFinish = vi.fn()
    const props = { ...base, from: 20, onFinish }
    const { container, rerender } = render(<IonRangeSlider {...props} />)
    down(handle(0), 20)
    move(root(container), 30)
    rerender(<IonRangeSlider {...props} disabled />)
    move(root(container), 50)
    up(root(container))
    expect(values()).toEqual([30])
    expect(onFinish).not.toHaveBeenCalled()
  })
})

describe('keyboard and ARIA', () => {
  it('supports arrows, WASD, paging and the ends', async () => {
    const onFinish = vi.fn()
    render(<IonRangeSlider {...base} from={50} onFinish={onFinish} />)
    const user = userEvent.setup()
    await user.tab()
    expect(handles()[0]).toHaveFocus()
    const steps: [string, number][] = [
      ['{ArrowRight}', 51],
      ['{ArrowUp}', 52],
      ['{ArrowLeft}', 51],
      ['{ArrowDown}', 50],
      ['d', 51],
      ['A', 50],
      ['{PageUp}', 60],
      ['{PageDown}', 50],
      ['{End}', 100],
      ['{Home}', 0],
    ]
    for (const [key, expected] of steps) {
      await user.keyboard(key)
      expect(values(), key).toEqual([expected])
    }
    expect(onFinish).toHaveBeenCalledTimes(steps.length)
  })

  it('leaves browser shortcuts alone and can be switched off', () => {
    const { rerender } = render(<IonRangeSlider {...base} from={50} />)
    fireEvent.keyDown(handle(0), { key: 'a', metaKey: true })
    expect(values()).toEqual([50])
    rerender(<IonRangeSlider {...base} from={50} keyboard={false} />)
    fireEvent.keyDown(handle(0), { key: 'ArrowRight' })
    expect(values()).toEqual([50])
  })

  it('names and bounds the handles', () => {
    render(
      <IonRangeSlider
        {...base}
        type="double"
        from={20}
        to={40}
        prefix="$"
        aria-label="Price"
        handle_labels={['Lowest', 'Highest']}
      />,
    )
    expect(screen.getByRole('group', { name: 'Price' })).toBeInTheDocument()
    const low = screen.getByRole('slider', { name: 'Lowest' })
    expect(low).toHaveAttribute('aria-valuetext', '$20')
    expect(low).toHaveAttribute('aria-valuemin', '0')
    expect(low).toHaveAttribute('aria-valuemax', '40')
  })
})

function Controlled({ onSeen }: { onSeen: (value: [number, number]) => void }) {
  const [value, setValue] = React.useState<[number, number]>([20, 40])
  return (
    <IonRangeSlider
      {...base}
      type="double"
      value={value}
      onValueChange={(next) => {
        onSeen(next)
        setValue(next)
      }}
    />
  )
}

describe('controlled value', () => {
  it('follows value and types it by slider type', () => {
    const seen = vi.fn()
    render(<Controlled onSeen={seen} />)
    fireEvent.keyDown(handle(1), { key: 'ArrowRight' })
    expect(seen).toHaveBeenCalledWith([20, 41])
    expect(values()).toEqual([20, 41])
  })

  it('does not move when the parent refuses', () => {
    const onValueChange = vi.fn()
    const { container } = render(<IonRangeSlider {...base} value={20} onValueChange={onValueChange} />)
    down(handle(0), 20)
    move(root(container), 30)
    move(root(container), 30.1)
    move(root(container), 20)
    move(root(container), 30)
    up(root(container))
    expect(values()).toEqual([20])
    expect(onValueChange.mock.calls.map(([value]) => value)).toEqual([30, 30])
  })

  it('starts on defaultValue', () => {
    const onValueCommit = vi.fn()
    render(<IonRangeSlider {...base} defaultValue={33} onValueCommit={onValueCommit} />)
    fireEvent.keyDown(handle(0), { key: 'ArrowRight' })
    expect(onValueCommit).toHaveBeenCalledWith(34, expect.objectContaining({ from: 34 }))
  })
})

describe('values', () => {
  it('works on entries', () => {
    const onChange = vi.fn()
    const { container } = render(
      <IonRangeSlider values={['S', 'M', 'L']} from={1} grid onChange={onChange} name="size" />,
    )
    expect(input(container)).toHaveValue('M')
    fireEvent.keyDown(handle(0), { key: 'ArrowRight' })
    expect(onChange.mock.calls[0]?.[0]).toMatchObject({ from: 2, from_value: 'L', from_pretty: 'L', max: 2 })
    expect(container.querySelectorAll('.irs-grid-text')).toHaveLength(3)
  })
})

describe('callbacks', () => {
  it('reports the documented result', () => {
    const onStart = vi.fn()
    const { container } = render(
      <React.StrictMode>
        <IonRangeSlider
          type="double"
          min={0}
          max={2000}
          from={500}
          to={1000}
          onStart={onStart}
          from_min={100}
        />
      </React.StrictMode>,
    )
    expect(onStart).toHaveBeenCalledTimes(1)
    expect(onStart).toHaveBeenCalledWith({
      input: input(container),
      slider: root(container),
      min: 0,
      max: 2000,
      from: 500,
      from_percent: 25,
      from_value: null,
      from_min: 100,
      from_max: null,
      to: 1000,
      to_percent: 50,
      to_value: null,
      to_min: null,
      to_max: null,
      min_pretty: '0',
      max_pretty: '2 000',
      from_pretty: '500',
      to_pretty: '1 000',
    } satisfies SliderResult)
  })

  it('binds scope', () => {
    const scope = {}
    let seen: unknown
    render(
      <IonRangeSlider
        scope={scope}
        onStart={function (this: unknown) {
          seen = this
        }}
      />,
    )
    expect(seen).toBe(scope)
  })
})

describe('ref', () => {
  const setup = (props: IonRangeSliderProps) => {
    const ref = React.createRef<IonRangeSliderRef>()
    const view = render(<IonRangeSlider {...props} ref={ref} />)
    return { ref, ...view }
  }

  it('update() merges options and fires onUpdate', () => {
    const onUpdate = vi.fn()
    const { ref, container } = setup({ ...base, onUpdate })
    act(() => ref.current?.update({ skin: 'big', min: 100, max: 500, from: 120, to: 240, type: 'double' }))
    expect(values()).toEqual([120, 240])
    expect(root(container)).toHaveClass('irs--big')
    expect(onUpdate).toHaveBeenCalledTimes(1)
    expect(ref.current?.getResult()).toMatchObject({ from: 120, to: 240, max: 500 })
  })

  it('a later prop change wins over update(), an unchanged prop does not', () => {
    const { ref, container, rerender } = setup({ ...base, skin: 'flat' })
    act(() => ref.current?.update({ skin: 'big' }))
    rerender(<IonRangeSlider {...base} skin="flat" ref={ref} />)
    expect(root(container)).toHaveClass('irs--big')
    rerender(<IonRangeSlider {...base} skin="round" ref={ref} />)
    expect(root(container)).toHaveClass('irs--round')
  })

  it('reset() goes back, focus() focuses the movable handle', () => {
    const { ref } = setup({ ...base, type: 'double', from: 20, to: 40, from_fixed: true })
    fireEvent.keyDown(handle(1), { key: 'End' })
    expect(values()).toEqual([20, 100])
    act(() => ref.current?.reset())
    expect(values()).toEqual([20, 40])
    act(() => ref.current?.focus())
    expect(handles()[1]).toHaveFocus()
    expect(ref.current?.element).toHaveClass('irs')
  })
})

describe('forms', () => {
  it('submits its value, unless disabled, and resets with the form', () => {
    const form = (props: IonRangeSliderProps) => (
      <form>
        <IonRangeSlider {...base} type="double" from={20} to={40} name="price" {...(props as object)} />
      </form>
    )
    const { container, rerender } = render(form({}))
    const element = container.querySelector('form') as HTMLFormElement
    fireEvent.keyDown(handle(0), { key: 'ArrowRight' })
    expect(new FormData(element).get('price')).toBe('21;40')
    act(() => element.reset())
    expect(new FormData(element).get('price')).toBe('20;40')
    rerender(form({ input_values_separator: '-' }))
    expect(new FormData(element).get('price')).toBe('20-40')
    rerender(form({ disable: true }))
    expect(new FormData(element).has('price')).toBe(false)
  })
})

describe('performance', () => {
  it('does not re-render the grid while dragging', () => {
    const prettify_grid = vi.fn(String)
    const { container } = render(<IonRangeSlider {...base} from={20} grid prettify_grid={prettify_grid} />)
    const calls = prettify_grid.mock.calls.length
    down(handle(0), 20)
    for (let x = 21; x < 60; x++) move(root(container), x)
    expect(values()).toEqual([59])
    expect(prettify_grid).toHaveBeenCalledTimes(calls)
  })
})

// The example from the README.
function Headless(props: UseRangeSliderOptions) {
  const slider = useRangeSlider(props)
  return (
    <div {...slider.getRootProps()}>
      <div {...slider.getPartProps('line')} className="my-track" />
      <span
        {...slider.getHandleProps('from')}
        aria-label="Volume"
        style={{ left: `calc((100% - 20px) * ${slider.position.from})` }}
      />
      <input {...slider.getInputProps()} />
    </div>
  )
}

describe('useRangeSlider', () => {
  it('drives custom markup', () => {
    const { container } = render(<Headless {...base} defaultValue={20} name="volume" />)
    down(part(container, '.my-track'), 70)
    up(part(container, '.my-track'))
    expect(values()).toEqual([70])
    fireEvent.keyDown(handle(0), { key: 'ArrowLeft' })
    expect(input(container)).toHaveValue('69')
  })
})
