import { _electron as electron, expect, test } from '@playwright/test'
import { existsSync, readdirSync, rmSync } from 'fs'
import { dirname } from 'path'

const samplePath = 'C:\\Repos\\Personal\\Conversion\\MVI_1265.MP4'
const sourceDir = dirname(samplePath)

function listGeneratedMp3(dirPath: string): string[] {
  return readdirSync(dirPath).filter((name) => /^MVI_1265( \(\d+\))?\.mp3$/i.test(name))
}

test('upload, preview, set params, convert, and save output', async () => {
  test.setTimeout(300000)
  expect(existsSync(samplePath)).toBeTruthy()

  for (const existing of listGeneratedMp3(sourceDir)) {
    rmSync(`${sourceDir}\\${existing}`, { force: true })
  }

  const electronApp = await electron.launch({ args: ['.'] })

  try {
    const page = await electronApp.firstWindow()
    await page.waitForSelector('text=Video Converter')

    const settings = await page.evaluate(async () => window.electronAPI.getSettings())
    const effectiveOutputDir = settings.lastOutputDir?.trim() || sourceDir
    if (effectiveOutputDir !== sourceDir && existsSync(effectiveOutputDir)) {
      for (const existing of listGeneratedMp3(effectiveOutputDir)) {
        rmSync(`${effectiveOutputDir}\\${existing}`, { force: true })
      }
    }

    await page.evaluate(({ inputPath }) => {
      const dropZone = document.querySelector('[data-testid="drop-zone"]')
      if (!dropZone) throw new Error('Drop zone not found')

      const fakeDataTransfer = {
        files: [{ path: inputPath, name: 'MVI_1265.MP4' }],
        getData: (type: string) => {
          if (type === 'text/uri-list') {
            const fileUri = `file:///${inputPath.replace(/\\/g, '/')}`
            return fileUri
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

    await expect(page.getByRole('button', { name: /MVI_1265\.MP4/i })).toBeVisible()

    await expect(page.locator('video')).toBeVisible()
    await expect(page.locator('video')).toHaveAttribute('src', /^(blob:|data:video\/mp4;base64,|file:)/)

    await page.locator('select').selectOption('mp3')
    await expect(page.getByRole('button', { name: /^Convert/ })).toBeEnabled()
    await page.getByRole('button', { name: /^Convert/ }).click({ force: true })

    await expect
      .poll(
        () => {
          const fromSource = existsSync(sourceDir) ? listGeneratedMp3(sourceDir).length : 0
          const fromEffective =
            effectiveOutputDir !== sourceDir && existsSync(effectiveOutputDir)
              ? listGeneratedMp3(effectiveOutputDir).length
              : 0
          return fromSource + fromEffective
        },
        { timeout: 240000 }
      )
      .toBeGreaterThan(0)

    const generated = [
      ...listGeneratedMp3(sourceDir).map((name) => `${sourceDir}\\${name}`),
      ...(effectiveOutputDir !== sourceDir && existsSync(effectiveOutputDir)
        ? listGeneratedMp3(effectiveOutputDir).map((name) => `${effectiveOutputDir}\\${name}`)
        : [])
    ]
    expect(generated.length).toBeGreaterThan(0)

    await expect(page.locator('text=done').first()).toBeVisible({ timeout: 120000 })
    const errorVisible = await page.locator('text=error').first().isVisible().catch(() => false)
    expect(errorVisible).toBeFalsy()
  } finally {
    await electronApp.close()
    for (const generated of listGeneratedMp3(sourceDir)) {
      rmSync(`${sourceDir}\\${generated}`, { force: true })
    }
  }
})
