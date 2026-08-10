import { _electron as electron, expect, test } from '@playwright/test'
import { existsSync } from 'fs'

const recordingPath = 'C:\\Repos\\Personal\\Conversion\\Recording.mp4'

test('Recording.mp4 preview plays after adding to queue', async () => {
  test.setTimeout(180000)
  expect(existsSync(recordingPath)).toBeTruthy()

  const app = await electron.launch({ args: ['.'] })

  try {
    const page = await app.firstWindow()
    await page.waitForSelector('text=Video Converter')

    await page.evaluate(({ inputPath }) => {
      const dropZone = document.querySelector('[data-testid="drop-zone"]')
      if (!dropZone) throw new Error('Drop zone not found')

      const fakeDataTransfer = {
        files: [{ path: inputPath, name: 'Recording.mp4' }],
        getData: (type: string) => {
          if (type === 'text/uri-list') {
            return `file:///${inputPath.replace(/\\/g, '/')}`
          }
          if (type === 'text/plain') {
            return inputPath
          }
          return ''
        }
      }

      const event = new Event('drop', { bubbles: true, cancelable: true }) as Event & {
        dataTransfer?: unknown
      }
      Object.defineProperty(event, 'dataTransfer', { value: fakeDataTransfer })
      dropZone.dispatchEvent(event)
    }, { inputPath: recordingPath })

    await expect(page.getByRole('button', { name: /Recording\.mp4/i })).toBeVisible()
    await expect(page.locator(`text=${recordingPath}`)).toBeVisible()
    await expect(page.locator('video')).toBeVisible()
    await page.getByRole('button', { name: /Play Preview/i }).click({ force: true })

    await expect
      .poll(
        async () => {
          return page.evaluate(() => {
            const video = document.querySelector('video')
            if (!video) return 0
            return video.currentTime
          })
        },
        { timeout: 30000 }
      )
      .toBeGreaterThan(0.25)
  } finally {
    await app.close()
  }
})