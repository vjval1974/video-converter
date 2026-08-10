import { _electron as electron } from '@playwright/test'
import { mkdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'

const candidates = [
  'C:/Users/bradley.goold/OneDrive - RightCrowd Software/Pictures/Surfing/Dbah and Snapper 3rd August 2026/MVI_1265.MP4',
  'C:/Repos/Personal/Conversion/MVI_1265.MP4'
]

const inputPath = candidates.find((path) => existsSync(path))

if (!inputPath) {
  throw new Error('No input video found for screenshot capture')
}

const artifactsDir = join(process.cwd(), 'test-results', 'preview-proof')
mkdirSync(artifactsDir, { recursive: true })

const app = await electron.launch({ args: ['.'] })

try {
  const page = await app.firstWindow()
  await page.waitForSelector('text=Video Converter')

  await page.evaluate(({ input }) => {
    const dropZone = document.querySelector('[data-testid="drop-zone"]')
    if (!dropZone) throw new Error('Drop zone not found')

    const fakeDataTransfer = {
      files: [{ path: input, name: 'MVI_1265.MP4' }],
      getData: (type) => {
        if (type === 'text/uri-list') return `file:///${input.replace(/\\/g, '/')}`
        if (type === 'text/plain') return input
        return ''
      }
    }

    const event = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', { value: fakeDataTransfer })
    dropZone.dispatchEvent(event)
  }, { input: inputPath })

  await page.waitForSelector('text=MVI_1265.MP4')
  await page.screenshot({ path: join(artifactsDir, 'preview-01-after-drop.png'), fullPage: true })

  await page.waitForFunction(() => {
    const video = document.querySelector('video')
    return Boolean(video && video.getAttribute('src') && video.getAttribute('src')?.length)
  }, { timeout: 120000 })

  await page.evaluate(async () => {
    const video = document.querySelector('video')
    if (!video) return
    try {
      await video.play()
    } catch {
      // ignore autoplay restrictions
    }
    await new Promise((resolve) => setTimeout(resolve, 2000))
  })

  const metrics = await page.evaluate(() => {
    const video = document.querySelector('video')
    if (!video) {
      return { hasVideo: false }
    }
    return {
      hasVideo: true,
      src: video.currentSrc || video.getAttribute('src'),
      currentTime: video.currentTime,
      readyState: video.readyState,
      paused: video.paused
    }
  })

  await page.screenshot({ path: join(artifactsDir, 'preview-02-playing.png'), fullPage: true })
  console.log('PREVIEW_METRICS', JSON.stringify(metrics, null, 2))
} finally {
  await app.close()
}
