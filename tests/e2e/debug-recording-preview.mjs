import { _electron as electron } from 'playwright'

const inputPath = 'C:\\Repos\\Personal\\Conversion\\Recording.mp4'

const app = await electron.launch({ args: ['.'] })

try {
  const page = await app.firstWindow()
  await page.waitForSelector('text=Video Converter')

  await page.evaluate((path) => {
    const dropZone = document.querySelector('[data-testid="drop-zone"]')
    if (!dropZone) throw new Error('Drop zone not found')

    const fakeDataTransfer = {
      files: [{ path, name: 'Recording.mp4' }],
      getData: (type) => {
        if (type === 'text/uri-list') return `file:///${path.replace(/\\/g, '/')}`
        if (type === 'text/plain') return path
        return ''
      }
    }

    const event = new Event('drop', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'dataTransfer', { value: fakeDataTransfer })
    dropZone.dispatchEvent(event)
  }, inputPath)

  await page.waitForTimeout(7000)

  const info = await page.evaluate(() => {
    const video = document.querySelector('video')
    const messages = Array.from(document.querySelectorAll('p')).map((element) => element.textContent ?? '')
    const filteredMessages = messages.filter((text) =>
      /preview|Could not|Buffering/i.test(text)
    )

    return {
      hasVideo: Boolean(video),
      src: video ? video.currentSrc || video.getAttribute('src') || '' : '',
      readyState: video ? video.readyState : -1,
      networkState: video ? video.networkState : -1,
      paused: video ? video.paused : true,
      currentTime: video ? video.currentTime : -1,
      duration: video ? video.duration : -1,
      errorCode: video?.error?.code ?? null,
      errorMessage: video?.error?.message ?? null,
      messages: filteredMessages
    }
  })

  console.log(JSON.stringify(info, null, 2))
} finally {
  await app.close()
}