import AxeBuilder from '@axe-core/playwright'
import type { Page } from '@playwright/test'
import { expect, test } from '@playwright/test'
import type { IonRangeSliderProps } from '../src'

const SKINS = ['flat', 'big', 'modern', 'sharp', 'round', 'square']

async function mount(page: Page, props: IonRangeSliderProps) {
  await page.waitForFunction(() => 'mount' in window)
  await page.evaluate((next) => window.mount(next), props)
  await expect(page.locator('.irs')).toBeVisible()
}

const center = async (page: Page, selector: string) => {
  const box = await page.locator(selector).boundingBox()
  if (!box) throw new Error(`${selector} is not on the page`)
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}
const values = (page: Page) =>
  page.getByRole('slider').evaluateAll((handles) => handles.map((handle) => Number(handle.ariaValueNow)))
const isVisible = (page: Page, selector: string) =>
  page.locator(selector).evaluate((node) => getComputedStyle(node).visibility === 'visible')

test.beforeEach(async ({ page }) => {
  await page.goto('/fixture.html')
})

for (const skin of SKINS) {
  test(`${skin}: the handle follows the pointer to both ends`, async ({ page }) => {
    await mount(page, { min: 0, max: 100, from: 50, skin })
    const start = await center(page, '.irs-handle')
    const track = await page.locator('.irs').boundingBox()
    if (!track) throw new Error('no track')
    await page.mouse.move(start.x, start.y)
    await page.mouse.down()
    await page.mouse.move(start.x + 80, start.y + 60, { steps: 4 })
    // Under the pointer, give or take one step of 1% of the track.
    expect(Math.abs((await center(page, '.irs-handle')).x - (start.x + 80))).toBeLessThan(4)
    await page.mouse.move(track.x + track.width + 200, start.y)
    expect(await values(page)).toEqual([100])
    await page.mouse.move(track.x - 200, start.y)
    expect(await values(page)).toEqual([0])
    await page.mouse.up()
    const log = await page.evaluate(() => window.log)
    expect(log.filter((entry) => entry.startsWith('finish'))).toEqual(['finish 0 100'])
    await expect(page.getByRole('slider')).toBeFocused()
  })
}

test('a click lands where the track is clicked, also after a resize and under a transform', async ({
  page,
}) => {
  await mount(page, { min: 0, max: 100, from: 0, skin: 'round' })
  const clickAt = async (fraction: number) => {
    const box = await page.locator('.irs').boundingBox()
    const line = await center(page, '.irs-line')
    if (!box) throw new Error('no slider')
    const handle = (await page.locator('.irs-handle').boundingBox())?.width ?? 0
    await page.mouse.click(box.x + handle / 2 + (box.width - handle) * fraction, line.y)
  }
  await clickAt(0.8)
  expect(await values(page)).toEqual([80])
  await page.locator('main').evaluate((node) => {
    node.style.width = '250px'
  })
  await clickAt(0.3)
  expect(await values(page)).toEqual([30])
  await page.locator('main').evaluate((node) => {
    node.style.transform = 'scale(1.6)'
    node.style.transformOrigin = '0 0'
  })
  await clickAt(0.6)
  expect(await values(page)).toEqual([60])
})

test('merges close value labels and hides covered min and max labels', async ({ page }) => {
  await mount(page, { type: 'double', min: 0, max: 1000, from: 300, to: 700 })
  expect(await isVisible(page, '.irs-from')).toBe(true)
  expect(await isVisible(page, '.irs-single')).toBe(false)
  expect(await isVisible(page, '.irs-min')).toBe(true)

  await mount(page, { type: 'double', min: 0, max: 1000, from: 490, to: 510 })
  expect(await isVisible(page, '.irs-from')).toBe(false)
  expect(await isVisible(page, '.irs-to')).toBe(false)
  await expect(page.locator('.irs-single')).toHaveText('490 — 510')
  expect(await isVisible(page, '.irs-single')).toBe(true)

  await mount(page, { type: 'double', min: 0, max: 1000, from: 0, to: 700 })
  expect(await isVisible(page, '.irs-min')).toBe(false)
  expect(await isVisible(page, '.irs-max')).toBe(true)
})

test('force_edges keeps every label inside', async ({ page }) => {
  await mount(page, {
    type: 'double',
    min: 100000,
    max: 900000,
    prefix: 'about ',
    grid: true,
    force_edges: true,
  })
  const box = await page.locator('.irs').boundingBox()
  if (!box) throw new Error('no slider')
  for (const label of await page.locator('.irs-from, .irs-to, .irs-grid-text').all()) {
    const rect = await label.boundingBox()
    if (!rect) throw new Error('no label')
    expect(rect.x).toBeGreaterThanOrEqual(box.x - 1)
    expect(rect.x + rect.width).toBeLessThanOrEqual(box.x + box.width + 1)
  }
})

test('grid labels never overlap', async ({ page }) => {
  await mount(page, { min: 0, max: 5000000, grid: true, grid_num: 20 })
  const boxes = await page.locator('.irs-grid-text').evaluateAll((labels) =>
    labels
      .filter((label) => getComputedStyle(label).visibility === 'visible')
      .map((label) => {
        const { left, right } = label.getBoundingClientRect()
        return { left, right }
      }),
  )
  expect(boxes.length).toBeGreaterThan(3)
  boxes.slice(1).forEach((box, index) => {
    expect(box.left).toBeGreaterThanOrEqual((boxes[index]?.right ?? 0) - 1)
  })
})

test('lays its labels out when a hidden slider is shown', async ({ page }) => {
  await page.locator('main').evaluate((node) => {
    node.style.display = 'none'
  })
  await page.waitForFunction(() => 'mount' in window)
  await page.evaluate(() => window.mount({ type: 'double', min: 0, max: 1000, from: 490, to: 510 }))
  await page.locator('main').evaluate((node) => {
    node.style.display = ''
  })
  await expect.poll(() => isVisible(page, '.irs-single')).toBe(true)
  expect(await isVisible(page, '.irs-from')).toBe(false)
})

test('has no accessibility violations', async ({ page }) => {
  await mount(page, { type: 'double', min: 0, max: 100, from: 20, to: 60, grid: true, skin: 'round' })
  // Label colours are ion.rangeSlider's; the labels are aria-hidden and themeable.
  const { violations } = await new AxeBuilder({ page })
    .include('.irs')
    .disableRules(['color-contrast'])
    .analyze()
  expect(violations).toEqual([])
})

test('touch: a horizontal swipe drags', async ({ browser, browserName }) => {
  test.skip(browserName !== 'chromium', 'synthesised touch needs CDP')
  const context = await browser.newContext({ hasTouch: true, baseURL: test.info().project.use.baseURL })
  const page = await context.newPage()
  await page.goto('/fixture.html')
  await mount(page, { min: 0, max: 100, from: 20, skin: 'round' })
  const { x, y } = await center(page, '.irs-handle')
  const client = await context.newCDPSession(page)
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', at?: number) =>
    client.send('Input.dispatchTouchEvent', { type, touchPoints: at === undefined ? [] : [{ x: at, y }] })
  await touch('touchStart', x)
  for (let step = 1; step <= 10; step++) await touch('touchMove', x + step * 10)
  await touch('touchEnd')
  expect((await values(page))[0]).toBeGreaterThan(40)
  await context.close()
})
