// Lets the e2e tests mount a slider with any props. Not part of the demo build.
import 'react-ion-slider/styles.css'
import * as React from 'react'
import { createRoot } from 'react-dom/client'
import type { IonRangeSliderProps } from 'react-ion-slider'
import IonRangeSlider from 'react-ion-slider'

declare global {
  interface Window {
    mount: (props: IonRangeSliderProps) => void
    log: string[]
  }
}

const root = createRoot(document.querySelector('main') as HTMLElement)
window.log = []
window.mount = (props) =>
  root.render(
    <React.StrictMode>
      <IonRangeSlider
        aria-label="Value"
        {...props}
        onChange={(result) => window.log.push(`change ${result.from} ${result.to}`)}
        onFinish={(result) => window.log.push(`finish ${result.from} ${result.to}`)}
      />
    </React.StrictMode>,
  )
