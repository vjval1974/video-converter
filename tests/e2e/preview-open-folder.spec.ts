import { _electron as electron, expect, test } from '@playwright/test'
import { copyFileSync, existsSync, rmSync } from 'fs'
import { dirname } from 'path'

const samplePath = 'C:\\Repos\\Personal\\Conversion\\MVI_1265.MP4'
const sourceDir = dirname(samplePath)
const secondPath = `${sourceDir}\\MVI_1265_copy.MP4`

test('preview tracks selected queue item and open folder uses resolved directory', async () => {
  test.setTimeout(180000)
  expect(existsSync(samplePath)).toBeTruthy()

  copyFileSync(samplePath, secondPath)

  const app = await electron.launch({ args: ['.'] })

  try {
    const page = await app.firstWindow()
    await page.waitForSelector('text=Video Converter')

    const hookInstalled = await app.evaluate(async ({ shell }) => {
      ;(globalThis as { __openedPath?: string }).__openedPath = ''
      const original = shell.openPath.bind(shell)
      shell.openPath = async (targetPath: string) => {
        ;(globalThis as { __openedPath?: string }).__openedPath = targetPath
        return ''
      }
      ;(globalThis as { __restoreOpenPath?: () => void }).__restoreOpenPath = () => {
        shell.openPath = original
      }
      return true
    })
    expect(hookInstalled).toBeTruthy()

    await page.evaluate(({ first, second }) => {
      const dropZone = document.querySelector('[data-testid="drop-zone"]')
      if (!dropZone) throw new Error('Drop zone not found')

      const fakeDataTransfer = {
        files: [
          { path: first, name: 'MVI_1265.MP4' },
          { path: second, name: 'MVI_1265_copy.MP4' }
        ],
        getData: (type: string) => {
          if (type === 'text/uri-list') {
            return `file:///${first.replace(/\\/g, '/')}\nfile:///${second.replace(/\\/g, '/')}`
          }
          if (type === 'text/plain') {
            return `${first}\n${second}`
          }
          return ''
        }
      }

      const event = new Event('drop', { bubbles: true, cancelable: true }) as Event & {
        dataTransfer?: unknown
      }
      Object.defineProperty(event, 'dataTransfer', { value: fakeDataTransfer })
      dropZone.dispatchEvent(event)
    }, { first: samplePath, second: secondPath })

    await expect(page.getByRole('button', { name: /MVI_1265\.MP4/i })).toBeVisible()
    await expect(page.getByRole('button', { name: /MVI_1265_copy\.MP4/i })).toBeVisible()

    await expect
      .poll(async () => {
        const previewPath = await page.evaluate(() => {
          return (
            Array.from(document.querySelectorAll('p'))
              .map((element) => element.textContent ?? '')
              .find((text) => /^[A-Za-z]:\\/.test(text)) ?? ''
          )
        })
        return previewPath === samplePath || previewPath === secondPath
      })
      .toBeTruthy()

    await page.getByRole('button', { name: /MVI_1265_copy\.MP4/i }).click()
    await expect(page.locator(`text=${secondPath}`)).toBeVisible()

    await expect(page.getByTestId('open-folder')).toBeEnabled()

    await page.getByTestId('open-folder').click({ force: true })

    await expect
      .poll(async () => app.evaluate(() => (globalThis as { __openedPath?: string }).__openedPath ?? ''))
      .toMatch(/^[A-Za-z]:\\|^\\\\/)
  } finally {
    await app.evaluate(() => {
      const restore = (globalThis as { __restoreOpenPath?: () => void }).__restoreOpenPath
      if (restore) restore()
      return true
    })
    await app.close()
    rmSync(secondPath, { force: true })
  }
})
