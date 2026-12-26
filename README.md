# react-ion-slider

[![npm](https://img.shields.io/npm/v/react-ion-slider.svg)](https://www.npmjs.com/package/react-ion-slider)
[![CI](https://github.com/gipyeong-lee/react-ion-slider/actions/workflows/ci.yml/badge.svg)](https://github.com/gipyeong-lee/react-ion-slider/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/react-ion-slider.svg)](./LICENSE)

The [ion.rangeSlider](https://github.com/IonDen/ion.rangeSlider) look and options as a native React component.

- **No jQuery and no dependencies.** React 16.8 or newer is all it needs.
- **Server rendering works.** The first paint is already in place, in Next.js or any other framework.
- **Accessible.** Real `role="slider"` handles, full keyboard support, visible focus.
- **Typed.** Written in TypeScript; a double slider's value is a `[number, number]`.
- **Extensible.** Six skins, CSS variables, render props, and a headless hook.

[**Live demo and playground**](https://gipyeong-lee.github.io/react-ion-slider/) · [Coming from v1?](./MIGRATION.md)

## Install

```sh
npm install react-ion-slider
```

```tsx
import IonRangeSlider from 'react-ion-slider'
import 'react-ion-slider/styles.css'

;<IonRangeSlider aria-label="Volume" min={0} max={100} defaultValue={40} />
```

Import the stylesheet before your own CSS, so that your rules win.

## Usage

### Controlled

```tsx
const [price, setPrice] = useState<[number, number]>([200, 700])

<IonRangeSlider
  type="double"
  aria-label="Price"
  min={0}
  max={1000}
  value={price}
  onValueChange={setPrice}
  onValueCommit={(value) => search(value)} // once, when the handle is released
/>
```

### With the ion.rangeSlider options

```tsx
;<IonRangeSlider
  type="double"
  skin="round"
  min={0}
  max={1000}
  from={200}
  to={700}
  prefix="$"
  grid
  onFinish={({ from, to }) => search(from, to)}
/>
```

`from` and `to` set the position and move the handles whenever the _props change_. In between, the user moves them freely. Use `value` when the parent must have the last word.

### Your own list of entries

```tsx
;<IonRangeSlider values={['S', 'M', 'L', 'XL']} from={1} onChange={(r) => setSize(r.from_value)} />
```

With `values`, positions (`from`, `to`, `value`) are indexes. The entry itself is in `from_value` and `to_value`.

### In a form

```tsx
;<IonRangeSlider name="price" type="double" min={0} max={1000} />
```

A hidden input submits `from;to` (or the single value), and follows a form reset.

### Next.js

Works as is, in the App Router and the Pages Router. No `dynamic(..., { ssr: false })` and no script tag. Pass callbacks from a client component.

## Styling

Set variables on the slider or any ancestor:

```tsx
;<IonRangeSlider skin="round" style={{ '--irs-accent': '#0f7b5f' } as React.CSSProperties} />
```

| Variable            | Meaning                                                                 |
| ------------------- | ----------------------------------------------------------------------- |
| `--irs-accent`      | Bar, handle and value labels                                            |
| `--irs-track-color` | The line behind the bar                                                 |
| `--irs-handle-size` | Handle width. Set this instead of `width`, since positions depend on it |
| `--irs-focus-color` | Focus ring                                                              |

The class names are those of ion.rangeSlider (`.irs-line`, `.irs-bar`, `.irs-handle`, …), so existing themes carry over. `skin="mine"` adds the class `irs--mine` for a skin of your own.

Labels and handles can be replaced:

```tsx
;<IonRangeSlider
  renderLabel={({ kind, text, value }) => (kind === 'max' ? <b>{text}</b> : text)}
  renderHandle={({ name, value, active }) => <Thumb pressed={active} />}
/>
```

### Headless

`useRangeSlider` has all of the behaviour and none of the markup:

```tsx
import { useRangeSlider } from 'react-ion-slider'

function MySlider(props) {
  const slider = useRangeSlider(props)
  return (
    <div {...slider.getRootProps()} style={{ position: 'relative', height: 24, touchAction: 'pan-y' }}>
      <div {...slider.getPartProps('line')} className="my-track" />
      <span
        {...slider.getHandleProps('from')}
        aria-label="Volume"
        style={{
          position: 'absolute',
          width: 20,
          height: 20,
          left: `calc((100% - 20px) * ${slider.position.from})`,
        }}
      />
      <input {...slider.getInputProps()} />
    </div>
  )
}
```

The track ends half a handle inside the root element on both sides, which is what the `calc()` accounts for.

## Props

### Value

| Prop           | Default      | Description                                                                        |
| -------------- | ------------ | ---------------------------------------------------------------------------------- |
| `type`         | `'single'`   | `'single'` or `'double'`                                                           |
| `value`        |              | Controlled value: a number, or `[from, to]` on a double slider                     |
| `defaultValue` |              | Starting value when uncontrolled                                                   |
| `from`, `to`   | `min`, `max` | Handle positions, see above                                                        |
| `min`, `max`   | `10`, `100`  | Range. `max` is always reachable, also when it is not a whole number of steps away |
| `step`         | `1`          | Every value is `min` plus whole steps                                              |
| `values`       |              | List of strings or numbers to pick from; replaces `min`, `max` and `step`          |

### Behaviour

| Prop                                       | Default | Description                                             |
| ------------------------------------------ | ------- | ------------------------------------------------------- |
| `disable` / `disabled`                     | `false` | Inactive, not submitted with a form                     |
| `block`                                    | `false` | Inactive, still submitted                               |
| `keyboard`                                 | `true`  | Arrows, W A S D, Page Up/Down, Home, End                |
| `min_interval`, `max_interval`             |         | Limits for the distance between the handles             |
| `drag_interval`                            | `false` | Drag the whole interval by its bar                      |
| `drag_over_limit`                          | `false` | A handle pushes the other one instead of stopping at it |
| `from_fixed`, `to_fixed`                   | `false` | Lock a handle                                           |
| `from_min`, `from_max`, `to_min`, `to_max` |         | Limits for one handle                                   |
| `from_shadow`, `to_shadow`                 | `false` | Show those limits on the track                          |

### Appearance

| Prop                                        | Default  | Description                                                                            |
| ------------------------------------------- | -------- | -------------------------------------------------------------------------------------- |
| `skin`                                      | `'flat'` | `flat`, `big`, `modern`, `round`, `sharp`, `square`, or your own                       |
| `grid`                                      | `false`  | Show a scale below the track                                                           |
| `grid_num`                                  | `4`      | Preferred number of grid units. May be adjusted so that labels sit on reachable values |
| `grid_snap`                                 | `false`  | One unit per step, up to 50                                                            |
| `grid_margin`                               | `true`   | Align the grid with the handle centres                                                 |
| `hide_min_max`, `hide_from_to`              | `false`  | Hide labels                                                                            |
| `force_edges`                               | `false`  | Keep labels inside the slider                                                          |
| `id`, `className`, `style`, `extra_classes` |          | Go on the root element                                                                 |

### Formatting

| Prop                                      | Default    | Description                                |
| ----------------------------------------- | ---------- | ------------------------------------------ |
| `prettify`                                |            | `(value: number) => string` for all labels |
| `prettify_grid`, `prettify_min_max`       | `prettify` | The same for some labels only              |
| `prettify_enabled`                        | `true`     | Turn formatting off                        |
| `prettify_separator`                      | `' '`      | Thousands separator                        |
| `prefix`, `postfix`                       |            | Around every value                         |
| `min_prefix`, `max_prefix`, `max_postfix` |            | On the first or last value only            |
| `decorate_both`                           | `true`     | Decorate both values of a merged label     |
| `values_separator`                        | `' — '`    | Between the values of a merged label       |
| `input_values_separator`                  | `';'`      | Between the values in the form input       |

### Accessibility and forms

| Prop                            | Description                                        |
| ------------------------------- | -------------------------------------------------- |
| `aria-label`, `aria-labelledby` | Name of the slider. Always set one                 |
| `handle_labels`                 | Names of the two handles, default `['From', 'To']` |
| `name`, `form`                  | For the hidden input                               |

### Callbacks

| Prop                                   | Called                                   |
| -------------------------------------- | ---------------------------------------- |
| `onValueChange(value, result)`         | On every change by the user              |
| `onValueCommit(value, result)`         | When a drag, press or key stroke ends    |
| `onChange(result)`, `onFinish(result)` | The same moments, ion.rangeSlider style  |
| `onStart(result)`                      | Once, after mounting                     |
| `onUpdate(result)`                     | After `update()` or `reset()` on the ref |

`result` has `from`, `to`, `min`, `max`, each with `_pretty`, plus `from_percent`, `from_value` and so on. See [`SliderResult`](./src/types.ts).

## Ref

```tsx
const slider = useRef<IonRangeSliderRef>(null)

slider.current.update({ max: 500, from: 120 }) // merge options
slider.current.reset() // back to the last given from/to
slider.current.focus()
slider.current.getResult()
```

A later change of a prop wins over what `update()` set for it. With a controlled `value`, change the value instead.

## Contributing

See [CONTRIBUTING.md](./CONTRIBUTING.md).

## License

[MIT](./LICENSE). The skins are derived from [ion.rangeSlider](https://github.com/IonDen/ion.rangeSlider) by Denis Ineshin, also MIT.
