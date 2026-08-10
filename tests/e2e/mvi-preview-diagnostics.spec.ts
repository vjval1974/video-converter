import { _electron as electron, expect, test } from '@playwright/test'
import { existsSync, mkdirSync, writeFileSync } from 'fs'
import { basename, dirname, join } from 'path'

const preferredMviFiles = [
  'C:\\Users\\bradley.goold\\OneDrive - RightCrowd Software\\Pictures\\Surfing\\Dbah and Snapper 3rd August 2026\\MVI_1245.MP4',
  'C:\\Users\\bradley.goold\\OneDrive - RightCrowd Software\\Pictures\\Surfing\\Dbah and Snapper 3rd August 2026\\MVI_1256.MP4',
  'C:\\Users\\bradley.goold\\OneDrive - RightCrowd Software\\Pictures\\Surfing\\Dbah and Snapper 3rd August 2026\\MVI_1263.MP4'
]

const fallbackRepoFiles = [
  'C:\\Repos\\Personal\\Conversion\\MVI_1256.MP4',
  'C:\\Repos\\Personal\\Conversion\\MVI_1257.MP4',
  'C:\\Repos\\Personal\\Conversion\\MVI_1258.MP4'
]

function pickFiles(): string[] {
  const preferred = preferredMviFiles.filter((filePath) => existsSync(filePath))
  if (preferred.length >= 3) return preferred.slice(0, 3)

  const fallback = fallbackRepoFiles.filter((filePath) => existsSync(filePath))
  if (fallback.length >= 3) return fallback.slice(0, 3)

  return [...preferred, ...fallback].slice(0, 3)
}

test('MVI preview diagnostics: each selected queue item plays and source updates', async () => {
  test.setTimeout(360000)

  const inputFiles = pickFiles()
  expect(inputFiles.length).toBe(3)

  const app = await electron.launch({ args: ['.'] })

  try {
    const page = await app.firstWindow()
    await page.waitForSelector('text=Video Converter')

    await page.evaluate((paths) => {
      const dropZone = document.querySelector('[data-testid="drop-zone"]')
      if (!dropZone) throw new Error('Drop zone not found')

      const fakeDataTransfer = {
        files: paths.map((filePath) => ({
          path: filePath,
          name: filePath.replace(/^.*[\\/]/, '')
        })),
        getData: (type: string) => {
          if (type === 'text/uri-list') {
            return paths.map((filePath) => `file:///${filePath.replace(/\\/g, '/')}`).join('\n')
          }
          if (type === 'text/plain') {
            return paths.join('\n')
          }
          return ''
        }
      }

      const event = new Event('drop', { bubbles: true, cancelable: true }) as Event & {
        dataTransfer?: unknown
      }
      Object.defineProperty(event, 'dataTransfer', { value: fakeDataTransfer })
      dropZone.dispatchEvent(event)
    }, inputFiles)

    for (const filePath of inputFiles) {
      await expect(page.getByRole('button', { name: new RegExp(basename(filePath).replace('.', '\\.'), 'i') })).toBeVisible()
    }

    const diagnostics: Array<{
      file: string
      visiblePathText: string
      src: string
      readyState: number
      paused: boolean
      currentTime: number
    }> = []

    for (const filePath of inputFiles) {
      const fileNamePattern = new RegExp(basename(filePath).replace('.', '\\.'), 'i')
      await page.getByRole('button', { name: fileNamePattern }).click({ force: true })

      await expect(page.locator(`text=${filePath}`)).toBeVisible({ timeout: 30000 })

      await page.evaluate(async () => {
        const video = document.querySelector('video')
        if (!video) throw new Error('Preview video element not found')
        try {
          await video.play()
        } catch {
          // Autoplay can be blocked in some harnesses; the polling check below remains authoritative.
        }
      })

      await expect
        .poll(
          async () => {
            return page.evaluate(() => {
              const video = document.querySelector('video')
              if (!video) return 0
              return video.currentTime
            })
          },
          { timeout: 60000 }
        )
        .toBeGreaterThan(0.25)

      await expect
        .poll(
          async () => {
            return page.evaluate(() => {
              const video = document.querySelector('video')
              if (!video) return 0
              return video.readyState
            })
          },
          { timeout: 30000 }
        )
        .toBeGreaterThanOrEqual(2)

      const snapshot = await page.evaluate(() => {
        const video = document.querySelector('video')
        const pathText = Array.from(document.querySelectorAll('p'))
          .map((element) => element.textContent ?? '')
          .find((text) => /^[A-Za-z]:\\/.test(text)) ?? ''

        if (!video) {
          return {
            src: '',
            readyState: 0,
            paused: true,
            currentTime: 0,
            visiblePathText: pathText
          }
        }

        return {
          src: video.currentSrc || video.getAttribute('src') || '',
          readyState: video.readyState,
          paused: video.paused,
          currentTime: video.currentTime,
          visiblePathText: pathText
        }
      })

      diagnostics.push({
        file: filePath,
        visiblePathText: snapshot.visiblePathText,
        src: snapshot.src,
        readyState: snapshot.readyState,
        paused: snapshot.paused,
        currentTime: snapshot.currentTime
      })
    }

    const outputDir = join(process.cwd(), 'test-results', 'mvi-diagnostics')
    mkdirSync(outputDir, { recursive: true })
    const reportPath = join(outputDir, 'mvi-preview-diagnostics.json')
    writeFileSync(reportPath, JSON.stringify({ files: inputFiles, diagnostics }, null, 2))

    expect(diagnostics.every((entry) => entry.currentTime > 0.25)).toBeTruthy()
    expect(diagnostics.every((entry) => entry.readyState >= 2)).toBeTruthy()
  } finally {
    await app.close()
  }
})