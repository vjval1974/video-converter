import { _electron as electron, expect, test } from '@playwright/test'
import { existsSync } from 'fs'

const sampleCandidates = [
  'C:\\Repos\\Personal\\Conversion\\Recording.mp4',
  'C:\\Repos\\Personal\\Conversion\\MVI_1256.MP4'
]

function pickSample(): string {
  for (const path of sampleCandidates) {
    if (existsSync(path)) return path
  }
  return sampleCandidates[0]
}

test('UI requirement checks: format default, labels, units, mute controls, and preview layout width', async () => {
  const samplePath = pickSample()
  expect(existsSync(samplePath)).toBeTruthy()

  const app = await electron.launch({ args: ['.'] })
  try {
    const page = await app.firstWindow()
    await page.waitForSelector('text=Video Converter')

    await expect(page.locator('select')).toHaveValue('mp4')
    await expect(page.getByText(/CRF/i)).toHaveCount(0)

    const speedLabel = page.getByText('Conversion speed:')
    await expect(speedLabel).toBeVisible()
    await expect(speedLabel).toHaveAttribute('title', /faster.*reduce output quality/i)
    await expect(page.getByText('Mute all clips')).toBeVisible()

    await page.evaluate(({ inputPath }) => {
      const dropZone = document.querySelector('[data-testid="drop-zone"]')
      if (!dropZone) throw new Error('Drop zone not found')

      const fakeDataTransfer = {
        files: [{ path: inputPath, name: inputPath.replace(/^.*[\\/]/, '') }],
        getData: (type: string) => {
          if (type === 'text/uri-list') {
            return `file:///${inputPath.replace(/\\/g, '/')}`
          }
          return ''
        }
      }

      const event = new Event('drop', { bubbles: true, cancelable: true }) as Event & {
        dataTransfer?: unknown
      }
      Object.defineProperty(event, 'dataTransfer', { value: fakeDataTransfer })
      dropZone.dispatchEvent(event)
    }, { inputPath: samplePath })

    await expect(page.getByText('px').first()).toBeVisible()
    await expect(page.getByTitle('Mute this clip')).toBeVisible()

    const hasLargerPreviewGrid = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('div')).some((div) =>
        div.className.includes('md:grid-cols-[2fr_1fr]')
      )
    })
    expect(hasLargerPreviewGrid).toBeTruthy()
  } finally {
    await app.close()
  }
})
