import { _electron as electron, expect, test } from '@playwright/test'
import { existsSync } from 'fs'
import { basename } from 'path'

const candidates = [
  'C:\\Repos\\Personal\\Conversion\\Recording (1).mp4',
  'C:\\Repos\\Personal\\Conversion\\Recording.mp4',
  'C:\\Repos\\Personal\\Conversion\\MVI_1256.MP4',
  'C:\\Repos\\Personal\\Conversion\\MVI_1257.MP4'
]

function pickTwoFiles(): [string, string] {
  const existing = candidates.filter((filePath) => existsSync(filePath))
  if (existing.length < 2) {
    throw new Error('Need at least two sample files for preview selection test')
  }
  return [existing[0], existing[1]]
}

test('selected queue video becomes preview source', async () => {
  test.setTimeout(180000)
  const [firstPath, secondPath] = pickTwoFiles()

  const app = await electron.launch({ args: ['.'] })

  try {
    const page = await app.firstWindow()
    await page.waitForSelector('text=Video Converter')

    await page.evaluate(({ first, second }) => {
      const dropZone = document.querySelector('[data-testid="drop-zone"]')
      if (!dropZone) throw new Error('Drop zone not found')

      const fakeDataTransfer = {
        files: [
          { path: first, name: first.replace(/^.*[\\/]/, '') },
          { path: second, name: second.replace(/^.*[\\/]/, '') }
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

      const event = new Event('drop', { bubbles: true, cancelable: true }) as Event & { dataTransfer?: unknown }
      Object.defineProperty(event, 'dataTransfer', { value: fakeDataTransfer })
      dropZone.dispatchEvent(event)
    }, { first: firstPath, second: secondPath })

    await page.getByRole('button', { name: new RegExp(basename(firstPath).replace('.', '\\.'), 'i') }).click({ force: true })
    await expect(page.locator(`text=${firstPath}`)).toBeVisible()
    await expect(page.locator('video')).toBeVisible()

    await page.getByRole('button', { name: new RegExp(basename(secondPath).replace('.', '\\.'), 'i') }).click({ force: true })
    await expect(page.locator(`text=${secondPath}`)).toBeVisible()

    await expect(page.locator('video')).toBeVisible()
  } finally {
    await app.close()
  }
})
