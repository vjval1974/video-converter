import { _electron as electron, expect, test } from '@playwright/test'
import { existsSync, readdirSync, rmSync, statSync } from 'fs'
import { dirname, join } from 'path'

const inputPath = 'C:\\Repos\\Personal\\Conversion\\Recording.mp4'
const sourceDir = dirname(inputPath)
const maxSizeMb = 1
const maxSizeBytes = maxSizeMb * 1024 * 1024

function listGeneratedMp4(dirPath: string): string[] {
  return readdirSync(dirPath).filter((name) => /^Recording( \(\d+\))?\.mp4$/i.test(name))
}

test('target size applies an absolute output cap', async () => {
  test.setTimeout(300000)
  expect(existsSync(inputPath)).toBeTruthy()

  const app = await electron.launch({ args: ['.'] })

  let effectiveOutputDir = sourceDir
  const runStartMs = Date.now()

  try {
    const page = await app.firstWindow()
    await page.waitForSelector('text=Video Converter')

    const settings = await page.evaluate(async () => window.electronAPI.getSettings())
    effectiveOutputDir = settings.lastOutputDir?.trim() || sourceDir

    for (const existing of listGeneratedMp4(effectiveOutputDir)) {
      const existingPath = join(effectiveOutputDir, existing)
      if (existingPath.toLowerCase() === inputPath.toLowerCase()) continue
      rmSync(existingPath, { force: true })
    }

    await page.locator('input[placeholder="Auto"]').first().fill(String(maxSizeMb))

    await page.evaluate(({ path }) => {
      const dropZone = document.querySelector('[data-testid="drop-zone"]')
      if (!dropZone) throw new Error('Drop zone not found')

      const fakeDataTransfer = {
        files: [{ path, name: 'Recording.mp4' }],
        getData: (type: string) => {
          if (type === 'text/uri-list') {
            return `file:///${path.replace(/\\/g, '/')}`
          }
          return ''
        }
      }

      const event = new Event('drop', { bubbles: true, cancelable: true }) as Event & {
        dataTransfer?: unknown
      }
      Object.defineProperty(event, 'dataTransfer', { value: fakeDataTransfer })
      dropZone.dispatchEvent(event)
    }, { path: inputPath })

    await expect(page.getByRole('button', { name: /^Convert/ })).toBeEnabled()
    await page.getByRole('button', { name: /^Convert/ }).click({ force: true })

    await expect(page.locator('text=done').first()).toBeVisible({ timeout: 180000 })

    await expect
      .poll(() => {
        const candidates = listGeneratedMp4(effectiveOutputDir)
        return candidates.filter((name) => {
          const fullPath = join(effectiveOutputDir, name)
          if (fullPath.toLowerCase() === inputPath.toLowerCase()) return false
          return statSync(fullPath).mtimeMs >= runStartMs
        }).length
      }, { timeout: 120000 })
      .toBeGreaterThan(0)

    const generated = listGeneratedMp4(effectiveOutputDir).filter((name) => {
      const fullPath = join(effectiveOutputDir, name)
      if (fullPath.toLowerCase() === inputPath.toLowerCase()) return false
      return statSync(fullPath).mtimeMs >= runStartMs
    })
    expect(generated.length).toBeGreaterThan(0)

    const newest = generated
      .map((name) => ({ name, mtimeMs: statSync(join(effectiveOutputDir, name)).mtimeMs }))
      .sort((a, b) => b.mtimeMs - a.mtimeMs)[0]

    const outputPath = join(effectiveOutputDir, newest.name)
    const outputSize = statSync(outputPath).size
    expect(outputSize).toBeLessThanOrEqual(maxSizeBytes)
  } finally {
    await app.close()
    for (const generated of listGeneratedMp4(effectiveOutputDir)) {
      const fullPath = join(effectiveOutputDir, generated)
      if (fullPath.toLowerCase() === inputPath.toLowerCase()) continue
      rmSync(fullPath, { force: true })
    }
  }
})
