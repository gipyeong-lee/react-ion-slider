// @vitest-environment node
import * as React from 'react'
import { renderToString } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import IonRangeSlider from '../src'

it('renders on the server, in place, without globals or warnings (#3, #10)', () => {
  const error = vi.spyOn(console, 'error')
  expect(typeof document).toBe('undefined')
  const html = renderToString(<IonRangeSlider type="double" min={0} max={100} from={25} to={75} grid />)
  expect(html).toContain('--irs-p:0.25')
  expect(html).toContain('aria-valuenow="75"')
  expect(error).not.toHaveBeenCalled()
})
