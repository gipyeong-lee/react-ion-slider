// Installs the packed package next to a given React version and drives it, the way a consumer would.
// Usage: node scripts/smoke-react.mjs 16.8
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const version = process.argv[2]
if (!version) throw new Error('Pass a React version, such as 18')

const test = `
const assert = require('node:assert')
const { JSDOM } = require('jsdom')
const errors = []
console.error = (...args) => errors.push(args.join(' '))

const { renderToString } = require('react-dom/server')
const React = require('react')
const { default: Slider, IonRangeSlider } = require('react-ion-slider')
assert.strictEqual(Slider, IonRangeSlider)
const html = renderToString(React.createElement(Slider, { min: 0, max: 100, from: 25, grid: true }))
assert.match(html, /--irs-p:0?\\.25/)

const { window } = new JSDOM('<main></main>', { pretendToBeVisual: true })
Object.assign(globalThis, { window, document: window.document, HTMLElement: window.HTMLElement })
// React 16's scheduler looks these up on the global object.
globalThis.requestAnimationFrame = window.requestAnimationFrame
globalThis.cancelAnimationFrame = window.cancelAnimationFrame
const ReactDOM = require('react-dom')
const container = document.querySelector('main')
const major = Number(React.version.split('.')[0])
const seen = []
const element = React.createElement(Slider, { min: 0, max: 100, from: 25, onChange: (r) => seen.push(r.from) })
if (major >= 18) require('react-dom/client').createRoot(container).render(element)
else ReactDOM.render(element, container)

setTimeout(() => {
  const handle = document.querySelector('[role=slider]')
  handle.dispatchEvent(new window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }))
  setTimeout(() => {
    assert.deepStrictEqual(seen, [26])
    assert.strictEqual(handle.getAttribute('aria-valuenow'), '26')
    assert.deepStrictEqual(errors, [])
    console.log('React ' + React.version + ': ok')
    process.exit(0)
  }, 50)
}, 100)
`

const directory = mkdtempSync(join(tmpdir(), 'ris-smoke-'))
try {
  const [{ filename }] = JSON.parse(
    execFileSync('npm', ['pack', '--json', '--ignore-scripts', '--pack-destination', directory], {
      encoding: 'utf8',
    }),
  )
  const run = (command, args) => execFileSync(command, args, { cwd: directory, stdio: 'inherit' })
  writeFileSync(join(directory, 'package.json'), '{ "private": true }')
  writeFileSync(join(directory, 'smoke.cjs'), test)
  const packages = [`react@${version}`, `react-dom@${version}`, 'jsdom@29', `./${filename}`]
  run('npm', ['install', '--no-audit', '--no-fund', '--silent', ...packages])
  run('node', ['smoke.cjs'])
} finally {
  rmSync(directory, { recursive: true, force: true })
}
