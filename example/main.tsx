import 'react-ion-slider/styles.css'
import './demo.css'
import * as React from 'react'
import { createRoot } from 'react-dom/client'
import type { IonRangeSliderProps } from 'react-ion-slider'
import IonRangeSlider from 'react-ion-slider'

const SKINS = ['flat', 'big', 'modern', 'sharp', 'round', 'square'] as const
const TOGGLES = [
  'grid',
  'grid_snap',
  'drag_interval',
  'drag_over_limit',
  'force_edges',
  'hide_min_max',
  'hide_from_to',
  'disable',
] as const
const NUMBERS = ['min', 'max', 'step', 'min_interval', 'max_interval'] as const

const REPOSITORY = 'https://github.com/gipyeong-lee/react-ion-slider'

function Playground() {
  const [skin, setSkin] = React.useState<(typeof SKINS)[number]>('round')
  const [double, setDouble] = React.useState(true)
  const [flags, setFlags] = React.useState<Partial<Record<(typeof TOGGLES)[number], boolean>>>({ grid: true })
  const [numbers, setNumbers] = React.useState<Partial<Record<(typeof NUMBERS)[number], number>>>({
    min: 0,
    max: 1000,
    step: 10,
  })
  const [prefix, setPrefix] = React.useState('$')
  const [shown, setShown] = React.useState('')

  const options = { ...numbers, ...flags, skin, prefix }
  const props: IonRangeSliderProps = double
    ? { ...options, type: 'double', defaultValue: [200, 700] }
    : { ...options, type: 'single', defaultValue: 400 }

  const code = Object.entries(props)
    .filter(([, value]) => value !== undefined && value !== false && value !== '' && value !== 'single')
    .map(([key, value]) => {
      if (value === true) return `  ${key}`
      return typeof value === 'string' ? `  ${key}="${value}"` : `  ${key}={${JSON.stringify(value)}}`
    })

  return (
    <section aria-labelledby="playground">
      <h2 id="playground">Playground</h2>
      <div className="stage">
        <IonRangeSlider
          {...props}
          aria-label="Playground"
          onStart={(result) => setShown(double ? `${result.from}, ${result.to}` : `${result.from}`)}
          onChange={(result) => setShown(double ? `${result.from}, ${result.to}` : `${result.from}`)}
        />
      </div>
      <p className="readout">
        onChange <output>{shown}</output>
      </p>
      <div className="controls">
        <fieldset>
          <legend>Skin</legend>
          {SKINS.map((name) => (
            <label key={name}>
              <input type="radio" name="skin" checked={skin === name} onChange={() => setSkin(name)} />
              {name}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Options</legend>
          <label>
            <input type="checkbox" checked={double} onChange={(event) => setDouble(event.target.checked)} />
            double
          </label>
          {TOGGLES.map((name) => (
            <label key={name}>
              <input
                type="checkbox"
                checked={!!flags[name]}
                onChange={(event) => setFlags({ ...flags, [name]: event.target.checked })}
              />
              {name}
            </label>
          ))}
        </fieldset>
        <fieldset>
          <legend>Values</legend>
          {NUMBERS.map((name) => (
            <label key={name} className="field">
              {name}
              <input
                type="number"
                value={numbers[name] ?? ''}
                onChange={(event) =>
                  setNumbers({
                    ...numbers,
                    [name]: event.target.value === '' ? undefined : Number(event.target.value),
                  })
                }
              />
            </label>
          ))}
          <label className="field">
            prefix
            <input value={prefix} onChange={(event) => setPrefix(event.target.value)} />
          </label>
        </fieldset>
      </div>
      <pre>
        <code>{`<IonRangeSlider\n${code.join('\n')}\n/>`}</code>
      </pre>
    </section>
  )
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const formatTime = (minutes: number) =>
  `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`

function Linked() {
  const [value, setValue] = React.useState(40)
  return (
    <>
      <IonRangeSlider aria-label="Volume" min={0} max={100} value={value} onValueChange={setValue} />
      <label className="field">
        value
        <input
          type="number"
          min={0}
          max={100}
          value={value}
          onChange={(event) => setValue(Number(event.target.value))}
        />
      </label>
    </>
  )
}

const EXAMPLES: { title: string; text: string; node: React.ReactNode }[] = [
  { title: 'Controlled', text: 'value and onValueChange, like any React input.', node: <Linked /> },
  {
    title: 'Custom entries',
    text: 'Pass values to pick from a list.',
    node: (
      <IonRangeSlider aria-label="Months" type="double" skin="modern" values={MONTHS} from={2} to={7} grid />
    ),
  },
  {
    title: 'Opening hours',
    text: 'prettify formats every label. Drag the bar to move the whole interval.',
    node: (
      <IonRangeSlider
        aria-label="Opening hours"
        type="double"
        skin="sharp"
        min={0}
        max={1440}
        step={15}
        from={540}
        to={1080}
        min_interval={60}
        drag_interval
        grid
        prettify={formatTime}
      />
    ),
  },
  {
    title: 'Your colours',
    text: 'Set --irs-accent on the slider or any ancestor.',
    node: (
      <IonRangeSlider
        aria-label="Tip"
        skin="round"
        min={0}
        max={30}
        from={15}
        postfix="%"
        style={{ '--irs-accent': '#0f7b5f' } as React.CSSProperties}
      />
    ),
  },
]

function App() {
  return (
    <main>
      <header>
        <h1>react-ion-slider</h1>
        <p>The ion.rangeSlider look and options as a native React component. No jQuery, no dependencies.</p>
        <p className="install">
          <code>npm install react-ion-slider</code> <a href={REPOSITORY}>GitHub</a>
        </p>
      </header>
      <Playground />
      <section aria-labelledby="examples">
        <h2 id="examples">Examples</h2>
        <div className="examples">
          {EXAMPLES.map(({ title, text, node }) => (
            <article key={title}>
              <h3>{title}</h3>
              <p>{text}</p>
              {node}
            </article>
          ))}
        </div>
      </section>
    </main>
  )
}

createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
