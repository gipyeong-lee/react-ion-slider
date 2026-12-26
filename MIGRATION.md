# Migrating from v1 to v2

v2 is a rewrite without jQuery. Option names, callback names, callback data and CSS classes are the same, so most code only needs the first two steps.

1. **Import the stylesheet.** It is no longer injected by JavaScript, which broke server rendering and made the order of your own CSS unpredictable.

   ```diff
    import IonRangeSlider from 'react-ion-slider'
   +import 'react-ion-slider/styles.css'
   ```

2. **Remove the workarounds.** Uninstall `jquery` and `prop-types` if nothing else uses them, and drop the jQuery `<script>` and `dynamic(..., { ssr: false })` in Next.js.

3. **Check the rest of this list** if you use any of it.

| v1                                                                   | v2                                                                  |
| -------------------------------------------------------------------- | ------------------------------------------------------------------- |
| React 15 – 17                                                        | React 16.8 and newer                                                |
| Every re-render of the parent moved the handle back to `from` / `to` | The handle moves only when those props change                       |
| `onUpdate` fired on every re-render                                  | Fires after `update()` and `reset()` on the ref                     |
| `result.input` and `result.slider` were jQuery objects               | They are DOM elements                                               |
| Labels were HTML                                                     | Labels are text, safe with user input. Use `renderLabel` for markup |
| `prettify` could be the name of a global function                    | Pass the function                                                   |
| `min: 0.5, step: 1` gave 0.5, 2, 3                                   | 0.5, 1.5, 2.5: always `min` plus whole steps                        |
| `max` off the step scale could be out of reach                       | Always reachable                                                    |
| `values={['10', '20']}` turned into numbers                          | Entries stay what they are. Pass numbers to have them formatted     |
| A grid label could name a value between two steps                    | `grid_num` adapts so that it cannot                                 |
| The visible track took focus                                         | Each handle takes focus                                             |
| A custom `.irs-handle { width }`                                     | Set `--irs-handle-size`                                             |
| `value_separator` in the prop types (it never worked)                | `values_separator`                                                  |
