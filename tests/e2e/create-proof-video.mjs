import { _electron as electron } from '@playwright/test'
import { mkdirSync, rmSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'

const require = createRequire(import.meta.url)
const ffmpegInstaller = require('@ffmpeg-installer/ffmpeg')

const basePath = 'C:/Repos/Personal/Conversion/Recording (1).mp4'
const secondPath = 'C:/Repos/Personal/Conversion/Recording.mp4'
if (!existsSync(basePath)) {
  throw new Error('Recording (1).mp4 is required for proof capture')
}
if (!existsSync(secondPath)) {
  throw new Error('Recording.mp4 is required for proof capture')
}

const artifactsDir = join(process.cwd(), 'test-results', 'proof-video')
const framesDir = join(artifactsDir, 'frames')
rmSync(framesDir, { recursive: true, force: true })
mkdirSync(framesDir, { recursive: true })

const app = await electron.launch({ args: ['.'] })

try {
  const page = await app.firstWindow()
  await page.setViewportSize({ width: 1365, height: 820 })
  await page.waitForSelector('text=Video Converter')

  await page.evaluate(({ first, second }) => {
    const dropZone = document.querySelector('[data-testid="drop-zone"]')
    if (!dropZone) throw new Error('Drop zone not found')

    const fakeDataTransfer = {
      files: [
        { path: first, name: 'Recording (1).mp4' },
        { path: second, name: 'Recording.mp4' }
      ],
      getData: (type) => {
        if (type === 'text/uri-list') {
          return `file:///${first.replace(/\\/g, '/')}\nfile:///${second.replace(/\\/g, '/')}`
        }
        if (type === 'text/plain') {
          return `${first}\n${second}`
        }
        return ''
      }
    }

    const event = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', { value: fakeDataTransfer })
    dropZone.dispatchEvent(event)
  }, { first: basePath, second: secondPath })

  await page.waitForSelector('text=Recording (1).mp4')
  await page
    .getByRole('button', { name: /Recording\.mp4/i })
    .first()
    .click({ force: true })
  await page.waitForSelector('text=Recording.mp4')
  await page.waitForSelector('video', { timeout: 60000 })
  await page.getByRole('button', { name: /Play Preview/i }).click({ force: true })

  await page.evaluate(async () => {
    const video = document.querySelector('video')
    if (!video) throw new Error('Preview video element missing')
    try {
      await video.play()
    } catch {
      // Ignore autoplay restrictions.
    }
  })

  for (let i = 0; i < 50; i++) {
    const framePath = join(framesDir, `frame-${String(i).padStart(3, '0')}.png`)
    await page.screenshot({ path: framePath })
    await page.waitForTimeout(120)
  }
} finally {
  await app.close()
}

const outputVideo = join(artifactsDir, 'preview-selection-proof.mp4')
rmSync(outputVideo, { force: true })

execFileSync(
  ffmpegInstaller.path,
  [
    '-y',
    '-framerate',
    '8',
    '-i',
    join(framesDir, 'frame-%03d.png'),
    '-c:v',
    'libx264',
    '-preset',
    'veryfast',
    '-crf',
    '24',
    '-pix_fmt',
    'yuv420p',
    '-movflags',
    '+faststart',
    outputVideo
  ],
  { stdio: 'inherit' }
)

console.log(`PROOF_VIDEO=${outputVideo}`)
